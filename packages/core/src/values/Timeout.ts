import type { JSONObject } from "@zwave-js/shared";
import { clamp } from "alcalzone-shared/math";

export type TimeoutUnit = "seconds" | "minutes" | "none" | "infinite";

/** An object that has the same shape as a Timeout instance */
export interface TimeoutLike {
	value: number;
	unit: TimeoutUnit;
}

/** Represents a timeout that is used by some command classes */
export class Timeout {
	public constructor(
		value: number,
		public unit: TimeoutUnit,
	) {
		if (value === 0 && (unit === "seconds" || unit === "minutes")) {
			this.unit = "none";
		}
		switch (unit) {
			case "none":
			case "infinite":
				value = 0;
				break;
		}
		this.value = value;
	}

	private _value!: number;
	public get value(): number {
		return this._value;
	}
	public set value(v: number) {
		this._value = clamp(v, 0, this.unit === "seconds" ? 60 : 191);
	}

	public static isTimeout(value: any): value is TimeoutLike {
		return (
			typeof value === "object"
			&& value != null
			&& "value" in value
			&& typeof value.value === "number"
			&& "unit" in value
			&& typeof value.unit === "string"
		);
	}

	/**
	 * Parses a timeout as represented in Report commands.
	 * Returns `undefined` for the reserved values 0x3D-0x40.
	 */
	public static parse(payload?: number): Timeout | undefined {
		if (payload == undefined) return undefined;
		if (payload === 0x00) return new Timeout(0, "none");
		if (payload === 0xff) return new Timeout(0, "infinite");
		if (payload <= 0x3c) return new Timeout(payload, "seconds");
		// 0x41 encodes 2 minutes
		if (payload >= 0x41) return new Timeout(payload - 0x3f, "minutes");
	}

	/** Serializes a timeout for a Set command */
	public serialize(): number {
		if (this.unit === "infinite") return 0xff;
		if (this.unit === "none" || this._value === 0) return 0x00;

		if (this.unit === "seconds") return clamp(this._value, 1, 60);
		// The minutes range starts at 2, so send 1 minute as 60 seconds
		if (this._value < 2) return 0x3c;
		return 0x3f + clamp(this._value, 2, 191);
	}

	public toJSON(): string | JSONObject {
		if (this.unit === "none" || this.unit === "infinite") return this.unit;
		return {
			value: this.value,
			unit: this.unit,
		};
	}

	public toMilliseconds(): number | undefined {
		switch (this.unit) {
			case "none":
				return 0;
			case "minutes":
				return this._value * 60000;
			case "seconds":
				return this._value * 1000;
			case "infinite":
				return Number.POSITIVE_INFINITY;
		}
	}

	public toString(): string {
		switch (this.unit) {
			case "minutes":
				return `[Timeout: ${this._value}${
					this.value === 1 ? "minute" : "minutes"
				}]`;
			case "seconds":
				return `[Timeout: ${this._value}${
					this.value === 1 ? "second" : "seconds"
				}]`;
			default:
				return `[Timeout: ${this.unit}]`;
		}
	}
}
