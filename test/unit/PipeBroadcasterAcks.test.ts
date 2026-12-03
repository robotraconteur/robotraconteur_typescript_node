// Copyright 2011-2026 Wason Technology, LLC
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//    http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import assert from "node:assert/strict";
import { test } from "node:test";
import { PipeBroadcaster, PipeServer } from "../../src/service/Pipe.js";

interface Internals
{
    connected(p: unknown): void;
    endpoints: { backlog: Set<number>; early_acks: Set<number>; active_sends: number }[];
}

function fakeEndpoint(): { ep: Record<string, unknown>; ack: (n: number) => void }
{
    let handler: ((e: unknown, n: number) => void) | null = null;
    let number = 0;
    const ep: Record<string, unknown> = {
        requestPacketAck: false,
        ignoreReceivedPackets: false,
        closed: false,
        endpoint: 1,
        index: 1,
        packetAckReceivedEvent: { addHandler: (h: (e: unknown, n: number) => void) => { handler = h; } },
        sendPacket: async () => ++number
    };
    return { ep, ack: (n: number) => handler!(ep, n) };
}

test("the broadcaster ignores acks for packets it is not sending, and keeps no backlog without a limit (Core CORE-RD-14)", async () =>
{
    const server = Object.create(PipeServer.prototype) as PipeServer<number>;
    for (const max of [-1, 5])
    {
        const b = new PipeBroadcaster<number>(server, max);
        const internals = b as unknown as Internals;
        const f = fakeEndpoint();
        internals.connected(f.ep);
        for (let i = 0; i < 10000; i++) f.ack(1000 + i);
        assert.equal(internals.endpoints[0]!.early_acks.size, 0);
        await b.sendPacket(1);
        await b.sendPacket(2);
        // Unacknowledged packets are tracked only with a limit
        assert.equal(internals.endpoints[0]!.backlog.size, max < 0 ? 0 : 2);
    }
});
