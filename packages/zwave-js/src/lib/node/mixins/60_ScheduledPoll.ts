import {
	BasicCCValues,
	type CCAPI,
	MultilevelSwitchCCValues,
	type SchedulePollOptions,
} from "@zwave-js/cc";
import {
	CommandClasses,
	MessagePriority,
	type ValueDB,
	type ValueID,
	type ValueRemovedArgs,
	type ValueUpdatedArgs,
	normalizeValueID,
	valueEquals,
} from "@zwave-js/core";
import { ObjectKeyMap, type Timer, setTimer } from "@zwave-js/shared";

import type { Driver } from "../../driver/Driver.js";
import type { DeviceClass } from "../DeviceClass.js";
import type { Endpoint } from "../Endpoint.js";

import { EndpointsMixin } from "./50_Endpoints.js";

export interface ScheduledPoll {
	timeout: Timer;
	expectedValue?: unknown;
	mappedBasic?: "waiting" | "confirmed" | "invalidated";
}

/** Defines functionality of Z-Wave nodes for scheduling polls for a later time and canceling scheduled polls */
export interface NodeSchedulePoll {
	/**
	 * @internal
	 * Returns whether a poll is currently scheduled for this node
	 */
	hasScheduledPolls(): boolean;

	/** @internal Record a mapped level or invalidate it for this poll. */
	updateBasicPoll(endpoint: number, level?: number): void;

	/**
	 * @internal
	 * Schedules a value to be polled after a given time. Only one schedule can be active for a given value ID.
	 * @returns `true` if the poll was scheduled, `false` otherwise
	 */
	schedulePoll(
		valueId: ValueID,
		options: SchedulePollOptions & { fromCC?: boolean },
	): boolean;

	/**
	 * @internal
	 * Cancels a poll that has been scheduled with schedulePoll.
	 *
	 * @param actualValue If given, this indicates the value that was received by a node, which triggered the poll to be canceled.
	 * If the scheduled poll expects a certain value and this matches the expected value for the scheduled poll, the poll will be canceled.
	 */
	cancelScheduledPoll(valueId: ValueID, actualValue?: unknown): boolean;

	/**
	 * @internal
	 * Cancels all polls that have been scheduled with schedulePoll.
	 */
	cancelAllScheduledPolls(): void;
}

export abstract class SchedulePollMixin
	extends EndpointsMixin
	implements NodeSchedulePoll
{
	public constructor(
		nodeId: number,
		driver: Driver,
		endpointIndex: number,
		deviceClass?: DeviceClass,
		supportedCCs?: CommandClasses[],
		valueDB?: ValueDB,
	) {
		super(
			nodeId,
			driver,
			endpointIndex,
			deviceClass,
			supportedCCs,
			valueDB,
		);

		// Avoid verifying a value change for which we recently received an update
		for (const event of ["value updated", "value removed"] as const) {
			this.valueDB.on(
				event,
				(args: ValueUpdatedArgs | ValueRemovedArgs) => {
					// Value updates caused by the driver should never cancel a scheduled poll
					if ("source" in args && args.source === "driver") return;

					if (
						this.cancelScheduledPoll(
							args,
							(args as ValueUpdatedArgs).newValue,
						)
					) {
						this.driver.controllerLog.logNode(
							this.id,
							"Scheduled poll canceled because expected value was received",
							"verbose",
						);
					}
				},
			);
		}
	}

	/**
	 * All polls that are currently scheduled for this node
	 */
	private _scheduledPolls = new ObjectKeyMap<ValueID, ScheduledPoll>();

	public hasScheduledPolls(): boolean {
		return this._scheduledPolls.size > 0;
	}

	private canUseMappedBasicReport(endpoint: Endpoint): boolean {
		// Basic V1 cannot confirm target and duration on a V4 dimmer.
		const version = endpoint.getCCVersion(
			CommandClasses["Multilevel Switch"],
		);
		return (
			!!this.driver.options.features?.skipConfirmedBasicPolls
			&& !this.driver.options.disableOptimisticValueUpdate
			&& this.isListening === true
			&& this.getEndpoint(endpoint.index) === endpoint
			&& !endpoint.supportsCC(CommandClasses.Basic)
			&& !endpoint.controlsCC(CommandClasses.Basic)
			&& endpoint.getCCVersion(CommandClasses.Basic) === 1
			&& version >= 1
			&& version <= 3
			&& endpoint.supportsCC(CommandClasses["Multilevel Switch"])
		);
	}

	public updateBasicPoll(endpoint: number, level?: number): void {
		if (!this.hasScheduledPolls()) return;
		const id = BasicCCValues.currentValue.endpoint(endpoint);
		const poll = this._scheduledPolls.get(normalizeValueID(id));
		if (!poll?.mappedBasic || poll.mappedBasic === "invalidated") return;
		// A delayed report must not re-arm a poll after another write.
		poll.mappedBasic =
			level !== undefined
			&& level === poll.expectedValue
			&& this.getValue(id) === level
				? "confirmed"
				: "invalidated";
	}

	public schedulePoll(
		valueId: ValueID,
		options: SchedulePollOptions & { fromCC?: boolean } = {},
	): boolean {
		const {
			timeoutMs = this.driver.options.timeouts.refreshValue,
			expectedValue,
		} = options;

		// Avoid false positives or false negatives due to a mis-formatted value ID
		valueId = normalizeValueID(valueId);

		// Try to retrieve the corresponding CC API
		const endpointInstance = this.getEndpoint(valueId.endpoint || 0);
		if (!endpointInstance) return false;

		const api = (
			(endpointInstance.commandClasses as any)[
				valueId.commandClass
			] as CCAPI
		).withOptions({
			// Verifying a value change after a user-initiated command is required for UI
			// feedback and should not be subject to the poll time requirements for background polling.
			// However we do not want to delay more important communication by polling, so reduce the
			// priority to NodeQuery - the same as for device interviews.
			maxSendAttempts: 1,
			priority: MessagePriority.NodeQuery,
		});

		// Check if the pollValue method is implemented
		if (!api.pollValue) return false;

		// make sure there is only one timeout instance per poll
		this.cancelScheduledPoll(valueId);
		const timeout = setTimer(async () => {
			// Keep the original deadline so a later command or report can revoke
			// a match, even when no optimistic update is emitted.
			const pending = this._scheduledPolls.get(valueId);
			if (pending?.timeout !== timeout) return;
			// clean up after the timeout
			this.cancelScheduledPoll(valueId);
			if (
				pending.mappedBasic === "confirmed"
				&& this.canUseMappedBasicReport(endpointInstance)
				&& this.getValue(valueId) === expectedValue
				&& this.getValue(
					MultilevelSwitchCCValues.currentValue.endpoint(
						endpointInstance.index,
					),
				) === expectedValue
			) {
				this.driver.controllerLog.logNode(
					this.id,
					"Skipping Basic poll after a matching mapped report",
					"verbose",
				);
				return;
			}
			try {
				await api.pollValue!.call(api, valueId);
			} catch {
				/* ignore */
			}
		}, timeoutMs).unref();
		const poll: ScheduledPoll = { timeout, expectedValue };
		if (
			options.fromCC
			&& this.driver.options.features?.skipConfirmedBasicPolls
			&& BasicCCValues.currentValue.is(valueId)
			&& typeof expectedValue === "number"
			&& Number.isInteger(expectedValue)
			&& expectedValue >= 0
			&& expectedValue <= 99
			&& this.canUseMappedBasicReport(endpointInstance)
		) {
			poll.mappedBasic = "waiting";
		}
		this._scheduledPolls.set(valueId, poll);

		return true;
	}

	public cancelScheduledPoll(
		valueId: ValueID,
		actualValue?: unknown,
	): boolean {
		// Avoid false positives or false negatives due to a mis-formatted value ID
		valueId = normalizeValueID(valueId);

		const poll = this._scheduledPolls.get(valueId);
		if (!poll) return false;

		if (
			actualValue !== undefined
			&& poll.expectedValue !== undefined
			&& !valueEquals(poll.expectedValue, actualValue)
		) {
			return false;
		}

		poll.timeout.clear();
		this._scheduledPolls.delete(valueId);

		return true;
	}

	public cancelAllScheduledPolls(): void {
		// Remove queued polls that would interfere with the interview
		for (const valueId of this._scheduledPolls.keys()) {
			this.cancelScheduledPoll(valueId);
		}
	}
}
