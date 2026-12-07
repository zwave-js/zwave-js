import { NodeIDType } from "@zwave-js/core";
import { Message, MessageOrigin } from "@zwave-js/serial";
import { Bytes } from "@zwave-js/shared";
import { test } from "vitest";

import {
	LearnModeIntent,
	LearnModeStatus,
	SetLearnModeCallback,
	SetLearnModeRequest,
	SetLearnModeResponse,
} from "./SetLearnModeMessages.js";

test("SetLearnModeCallback parses a 16-bit node ID", (t) => {
	// Learn Mode Started on a controller using 16-bit node IDs, assigned node ID 25
	const data = Bytes.from("010800508c0100190033", "hex");

	const msg = Message.parse(data, {
		nodeIdType: NodeIDType.Long,
	} as any) as SetLearnModeCallback;
	t.expect(msg).toBeInstanceOf(SetLearnModeCallback);
	t.expect(msg.callbackId).toBe(0x8c);
	t.expect(msg.status).toBe(LearnModeStatus.Started);
	t.expect(msg.assignedNodeId).toBe(25);
	t.expect(msg.statusMessage?.length).toBe(0);
});

test("SetLearnModeCallback parses an 8-bit node ID", (t) => {
	const data = Bytes.from("0107005001051900b5", "hex");

	const msg = Message.parse(data, {
		nodeIdType: NodeIDType.Short,
	} as any) as SetLearnModeCallback;
	t.expect(msg).toBeInstanceOf(SetLearnModeCallback);
	t.expect(msg.status).toBe(LearnModeStatus.ProtocolDone);
	t.expect(msg.assignedNodeId).toBe(25);
	t.expect(msg.statusMessage?.length).toBe(0);
});

for (const nodeIdType of [NodeIDType.Short, NodeIDType.Long]) {
	test(`SetLearnModeCallback round-trips with ${nodeIdType * 8}-bit node IDs`, async (t) => {
		const original = new SetLearnModeCallback({
			callbackId: 7,
			status: LearnModeStatus.Completed,
			assignedNodeId: 26,
			statusMessage: Uint8Array.from([0xaa, 0xbb]),
		});
		const parsed = Message.parse(
			await original.serialize({ nodeIdType } as any),
			{
				nodeIdType,
			} as any,
		) as SetLearnModeCallback;

		t.expect(parsed.callbackId).toBe(7);
		t.expect(parsed.status).toBe(LearnModeStatus.Completed);
		t.expect(parsed.assignedNodeId).toBe(26);
		t.expect([...parsed.statusMessage!]).toStrictEqual([0xaa, 0xbb]);
	});
}

test("SetLearnModeRequest round-trips", async (t) => {
	const original = new SetLearnModeRequest({
		callbackId: 3,
		intent: LearnModeIntent.Inclusion,
	});
	const parsed = Message.parse(await original.serialize({} as any), {
		origin: MessageOrigin.Host,
	} as any) as SetLearnModeRequest;

	t.expect(parsed).toBeInstanceOf(SetLearnModeRequest);
	t.expect(parsed.callbackId).toBe(3);
	t.expect(parsed.intent).toBe(LearnModeIntent.Inclusion);
});

test("SetLearnModeResponse round-trips", async (t) => {
	const original = new SetLearnModeResponse({ success: true });
	const parsed = Message.parse(
		await original.serialize({} as any),
		{} as any,
	) as SetLearnModeResponse;

	t.expect(parsed).toBeInstanceOf(SetLearnModeResponse);
	t.expect(parsed.isOK()).toBe(true);
});
