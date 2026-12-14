import {
	CommandClasses,
	type GetValueDB,
	MAX_NODES,
	type MaybeNotKnown,
	type MessageOrCCLogEntry,
	MessagePriority,
	type MessageRecord,
	type SupervisionResult,
	Timeout,
	type ValueID,
	ValueMetadata,
	type WithAddress,
	encodeBitMask,
	enumValuesToMetadataStates,
	getNodeTag,
	logDict,
	logList,
	logText,
	parseBitMask,
	validatePayload,
} from "@zwave-js/core";
import { Bytes, getEnumMemberName, pick } from "@zwave-js/shared";
import { validateArgs } from "@zwave-js/transformers";

import {
	CCAPI,
	POLL_VALUE,
	type PollValueImplementation,
	SET_VALUE,
	SET_VALUE_HOOKS,
	type SetValueImplementation,
	type SetValueImplementationHooksFactory,
	throwUnsupportedProperty,
	throwWrongValueType,
} from "../lib/API.js";
import {
	type CCRaw,
	CommandClass,
	type InterviewContext,
	type PersistValuesContext,
	type RefreshValuesContext,
	type RefreshValuesOptions,
	getEffectiveCCVersion,
} from "../lib/CommandClass.js";
import {
	API,
	CCCommand,
	ccValueProperty,
	ccValues,
	commandClass,
	expectedCCResponse,
	implementedVersion,
	useSupervision,
} from "../lib/CommandClassDecorators.js";
import { V } from "../lib/Values.js";
import {
	LocalProtectionState,
	ProtectionCommand,
	RFProtectionState,
} from "../lib/_Types.js";
import type { CCEncodingContext, CCParsingContext } from "../lib/traits.js";

export const ProtectionCCValues = V.defineCCValues(CommandClasses.Protection, {
	...V.staticProperty(
		"exclusiveControlNodeId",
		{
			...ValueMetadata.UInt8,
			min: 1,
			max: MAX_NODES,
			label: "Node ID with exclusive control",
		},
		{ minVersion: 2 },
	),
	...V.staticPropertyWithName("localProtectionState", "local", {
		...ValueMetadata.Number,
		label: "Local protection state",
		states: enumValuesToMetadataStates(LocalProtectionState),
	}),
	...V.staticPropertyWithName(
		"rfProtectionState",
		"rf",
		{
			...ValueMetadata.Number,
			label: "RF protection state",
			states: enumValuesToMetadataStates(RFProtectionState),
		},
		{ minVersion: 2 },
	),
	...V.staticProperty(
		"timeout",
		{
			...ValueMetadata.Timeout,
			label: "RF protection timeout",
		},
		{ minVersion: 2 },
	),
	...V.staticProperty("supportsExclusiveControl", undefined, {
		internal: true,
	}),
	...V.staticProperty("supportsTimeout", undefined, {
		internal: true,
	}),
	...V.staticProperty("supportedLocalStates", undefined, {
		internal: true,
	}),
	...V.staticProperty("supportedRFStates", undefined, {
		internal: true,
	}),
});

@API(CommandClasses.Protection)
export class ProtectionCCAPI extends CCAPI {
	public supportsCommand(cmd: ProtectionCommand): MaybeNotKnown<boolean> {
		switch (cmd) {
			case ProtectionCommand.Get:
				return this.isSinglecast();
			case ProtectionCommand.Set:
				return true; // This is mandatory
			case ProtectionCommand.SupportedGet:
				return this.version >= 2 && this.isSinglecast();
			case ProtectionCommand.TimeoutGet:
			case ProtectionCommand.TimeoutSet: {
				return (
					this.isSinglecast()
					&& this.tryGetValueDB()?.getValue<boolean>(
						ProtectionCCValues.supportsTimeout.endpoint(
							this.endpoint.index,
						),
					)
				);
			}
			case ProtectionCommand.ExclusiveControlGet:
			case ProtectionCommand.ExclusiveControlSet: {
				return (
					this.isSinglecast()
					&& this.tryGetValueDB()?.getValue<boolean>(
						ProtectionCCValues.supportsExclusiveControl.endpoint(
							this.endpoint.index,
						),
					)
				);
			}
		}
		return super.supportsCommand(cmd);
	}

	protected override get [SET_VALUE](): SetValueImplementation {
		return async function (this: ProtectionCCAPI, { property }, value) {
			const valueDB = this.tryGetValueDB();
			if (property === "local") {
				if (typeof value !== "number") {
					throwWrongValueType(
						this.ccId,
						property,
						"number",
						typeof value,
					);
				}
				// We need to set both values together, so retrieve the other one from the value DB
				const rf = valueDB?.getValue<RFProtectionState>(
					ProtectionCCValues.rfProtectionState.endpoint(
						this.endpoint.index,
					),
				);
				return this.set(value, rf);
			} else if (property === "rf") {
				if (typeof value !== "number") {
					throwWrongValueType(
						this.ccId,
						property,
						"number",
						typeof value,
					);
				}
				// We need to set both values together, so retrieve the other one from the value DB
				const local = valueDB?.getValue<LocalProtectionState>(
					ProtectionCCValues.localProtectionState.endpoint(
						this.endpoint.index,
					),
				);
				return this.set(
					local ?? LocalProtectionState.Unprotected,
					value,
				);
			} else if (property === "exclusiveControlNodeId") {
				if (typeof value !== "number") {
					throwWrongValueType(
						this.ccId,
						property,
						"number",
						typeof value,
					);
				}
				return this.setExclusiveControl(value);
			} else {
				throwUnsupportedProperty(this.ccId, property);
			}
		};
	}

	protected get [POLL_VALUE](): PollValueImplementation {
		return async function (this: ProtectionCCAPI, { property }) {
			switch (property) {
				case "local":
				case "rf":
					return (await this.get())?.[property];
				case "exclusiveControlNodeId":
					return this.getExclusiveControl();
				default:
					throwUnsupportedProperty(this.ccId, property);
			}
		};
	}

	protected [SET_VALUE_HOOKS]: SetValueImplementationHooksFactory = (
		{ property },
		value,
	) => {
		if (
			(property === "local" && typeof value === "number")
			|| (property === "rf" && typeof value === "number")
		) {
			return {
				forceVerifyChanges: () => true,
				verifyChanges: () => {
					if (this.isSinglecast()) {
						this.schedulePoll({ property }, value, {
							transition: "fast",
						});
					}
				},
			};
		}
	};

	public override isSetValueOptimistic(_valueId: ValueID): boolean {
		// Protection changes may be rejected depending on the node's current
		// exclusive/RF protection state, so we always read the state back.
		return false;
	}

	// oxlint-disable-next-line typescript/explicit-module-boundary-types
	public async get() {
		this.assertSupportsCommand(ProtectionCommand, ProtectionCommand.Get);

		const cc = new ProtectionCCGet({
			nodeId: this.endpoint.nodeId,
			endpointIndex: this.endpoint.index,
		});
		const response = await this.host.sendCommand<ProtectionCCReport>(
			cc,
			this.commandOptions,
		);
		if (response) {
			return pick(response, ["local", "rf"]);
		}
	}

	@validateArgs({ strictEnums: true })
	public async set(
		local: LocalProtectionState,
		rf?: RFProtectionState,
	): Promise<SupervisionResult | undefined> {
		this.assertSupportsCommand(ProtectionCommand, ProtectionCommand.Set);

		const cc = new ProtectionCCSet({
			nodeId: this.endpoint.nodeId,
			endpointIndex: this.endpoint.index,
			local,
			rf,
		});
		return this.host.sendCommand(cc, this.commandOptions);
	}

	// oxlint-disable-next-line typescript/explicit-module-boundary-types
	public async getSupported() {
		this.assertSupportsCommand(
			ProtectionCommand,
			ProtectionCommand.SupportedGet,
		);

		const cc = new ProtectionCCSupportedGet({
			nodeId: this.endpoint.nodeId,
			endpointIndex: this.endpoint.index,
		});
		const response =
			await this.host.sendCommand<ProtectionCCSupportedReport>(
				cc,
				this.commandOptions,
			);
		if (response) {
			return pick(response, [
				"supportsExclusiveControl",
				"supportsTimeout",
				"supportedLocalStates",
				"supportedRFStates",
			]);
		}
	}

	public async getExclusiveControl(): Promise<MaybeNotKnown<number>> {
		this.assertSupportsCommand(
			ProtectionCommand,
			ProtectionCommand.ExclusiveControlGet,
		);

		const cc = new ProtectionCCExclusiveControlGet({
			nodeId: this.endpoint.nodeId,
			endpointIndex: this.endpoint.index,
		});
		const response =
			await this.host.sendCommand<ProtectionCCExclusiveControlReport>(
				cc,
				this.commandOptions,
			);
		return response?.exclusiveControlNodeId;
	}

	@validateArgs()
	public async setExclusiveControl(
		nodeId: number,
	): Promise<SupervisionResult | undefined> {
		this.assertSupportsCommand(
			ProtectionCommand,
			ProtectionCommand.ExclusiveControlSet,
		);

		const cc = new ProtectionCCExclusiveControlSet({
			nodeId: this.endpoint.nodeId,
			endpointIndex: this.endpoint.index,
			exclusiveControlNodeId: nodeId,
		});
		return this.host.sendCommand(cc, this.commandOptions);
	}

	public async getTimeout(): Promise<MaybeNotKnown<Timeout>> {
		this.assertSupportsCommand(
			ProtectionCommand,
			ProtectionCommand.TimeoutGet,
		);

		const cc = new ProtectionCCTimeoutGet({
			nodeId: this.endpoint.nodeId,
			endpointIndex: this.endpoint.index,
		});
		const response = await this.host.sendCommand<ProtectionCCTimeoutReport>(
			cc,
			this.commandOptions,
		);
		return response?.timeout;
	}

	@validateArgs()
	public async setTimeout(
		timeout: Timeout,
	): Promise<SupervisionResult | undefined> {
		this.assertSupportsCommand(
			ProtectionCommand,
			ProtectionCommand.TimeoutSet,
		);

		const cc = new ProtectionCCTimeoutSet({
			nodeId: this.endpoint.nodeId,
			endpointIndex: this.endpoint.index,
			timeout,
		});
		return this.host.sendCommand(cc, this.commandOptions);
	}
}

@commandClass(CommandClasses.Protection)
@implementedVersion(2)
@ccValues(ProtectionCCValues)
export class ProtectionCC extends CommandClass {
	declare ccCommand: ProtectionCommand;

	public async interview(ctx: InterviewContext): Promise<void> {
		const node = this.getNode(ctx)!;
		const endpoint = this.getEndpoint(ctx)!;
		const api = CCAPI.create(
			CommandClasses.Protection,
			ctx,
			endpoint,
		).withOptions({
			priority: MessagePriority.NodeQuery,
			tag: "interview",
		});

		ctx.logNode(node.id, {
			endpoint: this.endpointIndex,
			message: `Interviewing ${this.ccName}...`,
			direction: "none",
		});

		// We need to do some queries after a potential timeout
		// In this case, do now mark this CC as interviewed completely
		let hadCriticalTimeout = false;

		// First find out what the device supports
		if (api.version >= 2) {
			ctx.logNode(node.id, {
				message: "querying protection capabilities...",
				direction: "outbound",
			});
			const resp = await api.getSupported();
			if (resp) {
				const logMessage = logText(
					"received protection capabilities:",
					{
						nested: logDict({
							"exclusive control": resp.supportsExclusiveControl,
							timeout: resp.supportsTimeout,
							"local protection states": logList(
								resp.supportedLocalStates.map((local) =>
									getEnumMemberName(
										LocalProtectionState,
										local,
									),
								),
							),
							"RF protection states": logList(
								resp.supportedRFStates.map((local) =>
									getEnumMemberName(RFProtectionState, local),
								),
							),
						}),
					},
				);
				ctx.logNode(node.id, {
					message: logMessage,
					direction: "inbound",
				});
			} else {
				hadCriticalTimeout = true;
			}
		}

		await this.refreshValues(ctx, { tag: "interview" });

		// Remember that the interview is complete
		if (!hadCriticalTimeout) this.setInterviewComplete(ctx, true);
	}

	public async refreshValues(
		ctx: RefreshValuesContext,
		options?: RefreshValuesOptions,
	): Promise<void> {
		const node = this.getNode(ctx)!;
		const endpoint = this.getEndpoint(ctx)!;
		const api = CCAPI.create(
			CommandClasses.Protection,
			ctx,
			endpoint,
		).withOptions({
			priority: options?.priority ?? MessagePriority.NodeQuery,
			tag: options?.tag,
		});

		const supportsExclusiveControl = !!this.getValue(
			ctx,
			ProtectionCCValues.supportsExclusiveControl,
		);
		const supportsTimeout = !!this.getValue(
			ctx,
			ProtectionCCValues.supportsTimeout,
		);

		// Query the current state
		ctx.logNode(node.id, {
			message: "querying protection status...",
			direction: "outbound",
		});
		const protectionResp = await api.get();
		if (protectionResp) {
			let logMessage = `received protection status:
local: ${getEnumMemberName(LocalProtectionState, protectionResp.local)}`;
			if (protectionResp.rf != undefined) {
				logMessage += `
rf     ${getEnumMemberName(RFProtectionState, protectionResp.rf)}`;
			}
			ctx.logNode(node.id, {
				message: logMessage,
				direction: "inbound",
			});
		}

		if (supportsTimeout) {
			// Query the current timeout
			ctx.logNode(node.id, {
				message: "querying protection timeout...",
				direction: "outbound",
			});
			const timeout = await api.getTimeout();
			if (timeout) {
				ctx.logNode(node.id, {
					message: `received timeout: ${timeout.toString()}`,
					direction: "inbound",
				});
			}
		}

		if (supportsExclusiveControl) {
			// Query the current timeout
			ctx.logNode(node.id, {
				message: "querying exclusive control node...",
				direction: "outbound",
			});
			const nodeId = await api.getExclusiveControl();
			if (nodeId != undefined) {
				ctx.logNode(node.id, {
					message:
						(nodeId !== 0 ? getNodeTag(nodeId) : `no node`)
						+ ` has exclusive control`,
					direction: "inbound",
				});
			}
		}
	}
}

// @publicAPI
export interface ProtectionCCSetOptions {
	local: LocalProtectionState;
	rf?: RFProtectionState;
}

@CCCommand(ProtectionCommand.Set)
@useSupervision()
export class ProtectionCCSet extends ProtectionCC {
	public constructor(options: WithAddress<ProtectionCCSetOptions>) {
		super(options);
		this.local = options.local;
		this.rf = options.rf;
	}

	public static from(raw: CCRaw, ctx: CCParsingContext): ProtectionCCSet {
		validatePayload(raw.payload.length >= 1);
		const local: LocalProtectionState = raw.payload[0] & 0b1111;
		let rf: RFProtectionState | undefined;
		if (raw.payload.length >= 2) {
			rf = raw.payload[1] & 0b1111;
		}

		return new this({
			nodeId: ctx.sourceNodeId,
			local,
			rf,
		});
	}

	public local: LocalProtectionState;
	public rf?: RFProtectionState;

	public serialize(ctx: CCEncodingContext): Promise<Bytes> {
		this.payload = Bytes.from([
			this.local & 0b1111,
			(this.rf ?? RFProtectionState.Unprotected) & 0b1111,
		]);

		const ccVersion = getEffectiveCCVersion(ctx, this);
		if (
			ccVersion < 2
			&& ctx.getDeviceConfig?.(this.nodeId as number)?.compat
				?.encodeCCsUsingTargetVersion
		) {
			// When forcing CC version 1, only include the local state
			this.payload = this.payload.subarray(0, 1);
		}

		return super.serialize(ctx);
	}

	public toLogEntry(ctx?: GetValueDB): MessageOrCCLogEntry {
		const message: MessageRecord = {
			local: getEnumMemberName(LocalProtectionState, this.local),
		};
		if (this.rf != undefined) {
			message.rf = getEnumMemberName(RFProtectionState, this.rf);
		}
		return {
			...super.toLogEntry(ctx),
			message,
		};
	}
}

// @publicAPI
export interface ProtectionCCReportOptions {
	local: LocalProtectionState;
	rf?: RFProtectionState;
}

@CCCommand(ProtectionCommand.Report)
@ccValueProperty("local", ProtectionCCValues.localProtectionState)
@ccValueProperty("rf", ProtectionCCValues.rfProtectionState)
export class ProtectionCCReport extends ProtectionCC {
	public constructor(options: WithAddress<ProtectionCCReportOptions>) {
		super(options);
		this.local = options.local;
		this.rf = options.rf;
	}

	public static from(raw: CCRaw, ctx: CCParsingContext): ProtectionCCReport {
		validatePayload(raw.payload.length >= 1);
		const local: LocalProtectionState = raw.payload[0] & 0b1111;
		let rf: RFProtectionState | undefined;
		if (raw.payload.length >= 2) {
			rf = raw.payload[1] & 0b1111;
		}

		return new this({
			nodeId: ctx.sourceNodeId,
			local,
			rf,
		});
	}

	public readonly local: LocalProtectionState;

	public readonly rf?: RFProtectionState;

	public serialize(ctx: CCEncodingContext): Promise<Bytes> {
		this.payload =
			this.rf !== undefined
				? Bytes.from([this.local & 0b1111, this.rf & 0b1111])
				: Bytes.from([this.local & 0b1111]);
		return super.serialize(ctx);
	}

	public toLogEntry(ctx?: GetValueDB): MessageOrCCLogEntry {
		const message: MessageRecord = {
			local: getEnumMemberName(LocalProtectionState, this.local),
		};
		if (this.rf != undefined) {
			message.rf = getEnumMemberName(RFProtectionState, this.rf);
		}
		return {
			...super.toLogEntry(ctx),
			message,
		};
	}
}

@CCCommand(ProtectionCommand.Get)
@expectedCCResponse(ProtectionCCReport)
export class ProtectionCCGet extends ProtectionCC {}

// @publicAPI
export interface ProtectionCCSupportedReportOptions {
	supportsTimeout: boolean;
	supportsExclusiveControl: boolean;
	supportedLocalStates: LocalProtectionState[];
	supportedRFStates: RFProtectionState[];
}

@CCCommand(ProtectionCommand.SupportedReport)
@ccValueProperty(
	"supportsExclusiveControl",
	ProtectionCCValues.supportsExclusiveControl,
)
@ccValueProperty("supportsTimeout", ProtectionCCValues.supportsTimeout)
@ccValueProperty(
	"supportedLocalStates",
	ProtectionCCValues.supportedLocalStates,
)
@ccValueProperty("supportedRFStates", ProtectionCCValues.supportedRFStates)
export class ProtectionCCSupportedReport extends ProtectionCC {
	public constructor(
		options: WithAddress<ProtectionCCSupportedReportOptions>,
	) {
		super(options);
		this.supportsTimeout = options.supportsTimeout;
		this.supportsExclusiveControl = options.supportsExclusiveControl;
		this.supportedLocalStates = options.supportedLocalStates;
		this.supportedRFStates = options.supportedRFStates;
	}

	public static from(
		raw: CCRaw,
		ctx: CCParsingContext,
	): ProtectionCCSupportedReport {
		validatePayload(raw.payload.length >= 5);
		const supportsTimeout = !!(raw.payload[0] & 0b1);
		const supportsExclusiveControl = !!(raw.payload[0] & 0b10);
		const supportedLocalStates: LocalProtectionState[] = parseBitMask(
			raw.payload.subarray(1, 3),
			LocalProtectionState.Unprotected,
		);
		const supportedRFStates: RFProtectionState[] = parseBitMask(
			raw.payload.subarray(3, 5),
			RFProtectionState.Unprotected,
		);

		return new this({
			nodeId: ctx.sourceNodeId,
			supportsTimeout,
			supportsExclusiveControl,
			supportedLocalStates,
			supportedRFStates,
		});
	}

	public persistValues(ctx: PersistValuesContext): boolean {
		if (!super.persistValues(ctx)) return false;

		// This command only exists in V2. Ignore it if the device advertises a lower version.
		if (getEffectiveCCVersion(ctx, this) < 2) return true;

		// update metadata (partially) for the local and rf values
		const localStateValue = ProtectionCCValues.localProtectionState;
		this.setMetadata(ctx, localStateValue, {
			...localStateValue.meta,
			states: enumValuesToMetadataStates(
				LocalProtectionState,
				this.supportedLocalStates,
			),
		});

		const rfStateValue = ProtectionCCValues.rfProtectionState;
		this.setMetadata(ctx, rfStateValue, {
			...rfStateValue.meta,
			states: enumValuesToMetadataStates(
				RFProtectionState,
				this.supportedRFStates,
			),
		});

		return true;
	}

	public readonly supportsExclusiveControl: boolean;

	public readonly supportsTimeout: boolean;

	public readonly supportedLocalStates: LocalProtectionState[];

	public readonly supportedRFStates: RFProtectionState[];

	public serialize(ctx: CCEncodingContext): Promise<Bytes> {
		const flags =
			(this.supportsTimeout ? 0b1 : 0)
			| (this.supportsExclusiveControl ? 0b10 : 0);
		this.payload = Bytes.concat([
			[flags],
			encodeBitMask(
				this.supportedLocalStates,
				15,
				LocalProtectionState.Unprotected,
			),
			encodeBitMask(
				this.supportedRFStates,
				15,
				RFProtectionState.Unprotected,
			),
		]);
		return super.serialize(ctx);
	}

	public toLogEntry(ctx?: GetValueDB): MessageOrCCLogEntry {
		return {
			...super.toLogEntry(ctx),
			message: {
				"supports exclusive control": this.supportsExclusiveControl,
				"supports timeout": this.supportsTimeout,
				"local protection states": logList(
					this.supportedLocalStates.map((local) =>
						getEnumMemberName(LocalProtectionState, local),
					),
				),
				"RF protection states": logList(
					this.supportedRFStates.map((rf) =>
						getEnumMemberName(RFProtectionState, rf),
					),
				),
			},
		};
	}
}

@CCCommand(ProtectionCommand.SupportedGet)
@expectedCCResponse(ProtectionCCSupportedReport)
export class ProtectionCCSupportedGet extends ProtectionCC {}

// @publicAPI
export interface ProtectionCCExclusiveControlReportOptions {
	exclusiveControlNodeId: number;
}

@CCCommand(ProtectionCommand.ExclusiveControlReport)
@ccValueProperty(
	"exclusiveControlNodeId",
	ProtectionCCValues.exclusiveControlNodeId,
)
export class ProtectionCCExclusiveControlReport extends ProtectionCC {
	public constructor(
		options: WithAddress<ProtectionCCExclusiveControlReportOptions>,
	) {
		super(options);
		this.exclusiveControlNodeId = options.exclusiveControlNodeId;
	}

	public static from(
		raw: CCRaw,
		ctx: CCParsingContext,
	): ProtectionCCExclusiveControlReport {
		validatePayload(raw.payload.length >= 1);
		const exclusiveControlNodeId = raw.payload[0];

		return new this({
			nodeId: ctx.sourceNodeId,
			exclusiveControlNodeId,
		});
	}

	public readonly exclusiveControlNodeId: number;

	public serialize(ctx: CCEncodingContext): Promise<Bytes> {
		this.payload = Bytes.from([this.exclusiveControlNodeId]);
		return super.serialize(ctx);
	}

	public toLogEntry(ctx?: GetValueDB): MessageOrCCLogEntry {
		return {
			...super.toLogEntry(ctx),
			message: {
				"exclusive control node id": this.exclusiveControlNodeId,
			},
		};
	}
}

@CCCommand(ProtectionCommand.ExclusiveControlGet)
@expectedCCResponse(ProtectionCCExclusiveControlReport)
export class ProtectionCCExclusiveControlGet extends ProtectionCC {}

// @publicAPI
export interface ProtectionCCExclusiveControlSetOptions {
	exclusiveControlNodeId: number;
}

@CCCommand(ProtectionCommand.ExclusiveControlSet)
@expectedCCResponse(ProtectionCCReport)
@useSupervision()
export class ProtectionCCExclusiveControlSet extends ProtectionCC {
	public constructor(
		options: WithAddress<ProtectionCCExclusiveControlSetOptions>,
	) {
		super(options);
		this.exclusiveControlNodeId = options.exclusiveControlNodeId;
	}

	public static from(
		raw: CCRaw,
		ctx: CCParsingContext,
	): ProtectionCCExclusiveControlSet {
		validatePayload(raw.payload.length >= 1);
		return new this({
			nodeId: ctx.sourceNodeId,
			exclusiveControlNodeId: raw.payload[0],
		});
	}

	public exclusiveControlNodeId: number;

	public serialize(ctx: CCEncodingContext): Promise<Bytes> {
		this.payload = Bytes.from([this.exclusiveControlNodeId]);
		return super.serialize(ctx);
	}

	public toLogEntry(ctx?: GetValueDB): MessageOrCCLogEntry {
		return {
			...super.toLogEntry(ctx),
			message: {
				"exclusive control node id": this.exclusiveControlNodeId,
			},
		};
	}
}

// @publicAPI
export interface ProtectionCCTimeoutReportOptions {
	timeout: Timeout;
}

@CCCommand(ProtectionCommand.TimeoutReport)
@ccValueProperty("timeout", ProtectionCCValues.timeout)
export class ProtectionCCTimeoutReport extends ProtectionCC {
	public constructor(options: WithAddress<ProtectionCCTimeoutReportOptions>) {
		super(options);
		this.timeout = options.timeout;
	}

	public static from(
		raw: CCRaw,
		ctx: CCParsingContext,
	): ProtectionCCTimeoutReport {
		validatePayload(raw.payload.length >= 1);
		const timeout = Timeout.parse(raw.payload[0]);
		if (!timeout) {
			validatePayload.fail(
				`Reserved Protection timeout value 0x${raw.payload[0].toString(16)}`,
			);
		}

		return new this({
			nodeId: ctx.sourceNodeId,
			timeout,
		});
	}

	public readonly timeout: Timeout;

	public serialize(ctx: CCEncodingContext): Promise<Bytes> {
		this.payload = Bytes.from([this.timeout.serialize()]);
		return super.serialize(ctx);
	}

	public toLogEntry(ctx?: GetValueDB): MessageOrCCLogEntry {
		return {
			...super.toLogEntry(ctx),
			message: { timeout: this.timeout.toString() },
		};
	}
}

@CCCommand(ProtectionCommand.TimeoutGet)
@expectedCCResponse(ProtectionCCTimeoutReport)
export class ProtectionCCTimeoutGet extends ProtectionCC {}

// @publicAPI
export interface ProtectionCCTimeoutSetOptions {
	timeout: Timeout;
}

@CCCommand(ProtectionCommand.TimeoutSet)
@expectedCCResponse(ProtectionCCReport)
@useSupervision()
export class ProtectionCCTimeoutSet extends ProtectionCC {
	public constructor(options: WithAddress<ProtectionCCTimeoutSetOptions>) {
		super(options);
		this.timeout = options.timeout;
	}

	public static from(
		raw: CCRaw,
		ctx: CCParsingContext,
	): ProtectionCCTimeoutSet {
		validatePayload(raw.payload.length >= 1);
		const timeout = Timeout.parse(raw.payload[0]);
		if (!timeout) {
			validatePayload.fail(
				`Reserved Protection timeout value 0x${raw.payload[0].toString(16)}`,
			);
		}

		return new this({
			nodeId: ctx.sourceNodeId,
			timeout,
		});
	}

	public timeout: Timeout;

	public serialize(ctx: CCEncodingContext): Promise<Bytes> {
		this.payload = Bytes.from([this.timeout.serialize()]);
		return super.serialize(ctx);
	}

	public toLogEntry(ctx?: GetValueDB): MessageOrCCLogEntry {
		return {
			...super.toLogEntry(ctx),
			message: { timeout: this.timeout.toString() },
		};
	}
}
