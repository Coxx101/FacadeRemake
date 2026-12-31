import asyncio
import unittest
from unittest.mock import AsyncMock, Mock
from pydantic import ValidationError

from facade_remake.engine.dinner import Dinner, Exchange, Line


def line(speaker="grace"):
    return Line(speaker=speaker, text="我还在画画。", face="happy", listener="thinking")


class LiveDinnerTests(unittest.IsolatedAsyncioTestCase):
    def test_decision_uses_latest_explicit_input_and_silence_never_agrees(self):
        for decision, silence, expected in [
            ("yes", False, "lm_5a_reconcile"),
            ("no", False, "lm_5b_breakup"),
            ("yes", True, "lm_5b_breakup"),
        ]:
            game = Dinner(Mock())
            reply = Exchange(lines=[line()], complete=True, decision="yes")
            for _ in range(6):
                game.advance(reply, False)
            self.assertEqual(game.scene.id, "sl_final_decision")
            game.advance(reply.model_copy(update={"decision": "unclear"}), False)
            self.assertFalse(game.stages.get_current().is_ending)
            game.advance(reply.model_copy(update={"decision": decision}), silence)
            self.assertEqual(game.stages.get_current().id, expected)
            self.assertTrue(game.stages.get_current().ending_content)

    async def test_interruption_does_not_apply_unspoken_lines(self):
        game = Dinner(Mock())
        game.generate = AsyncMock(return_value=Exchange(lines=[line(), line("trip")], complete=True))
        ws = AsyncMock()
        emitted = asyncio.Event()
        ws.send_json.side_effect = lambda _: emitted.set()
        task = asyncio.create_task(game.respond(ws, None, None, "Grace，你在画画吗？"))
        await asyncio.wait_for(emitted.wait(), 1)
        task.cancel()
        with self.assertRaises(asyncio.CancelledError):
            await task
        self.assertEqual(game.scene.id, "sl_welcome")
        self.assertEqual([row[0] for row in game.history], ["玩家", "grace"])
        self.assertEqual(ws.send_json.call_args.args[0]["listener"], "thinking")

    async def test_invalid_response_can_be_retried(self):
        game = Dinner(Mock())
        game.generate = AsyncMock(side_effect=ValueError("invalid response"))
        ws = AsyncMock()
        await game.respond(ws, None, None, "hello")
        self.assertEqual(ws.send_json.call_args.args[0]["type"], "error")
        self.assertEqual(game.history, [])
        self.assertEqual(game.turn, 0)

    def test_invalid_speaker_or_mood_rejected(self):
        for key in ("speaker", "face", "listener"):
            with self.assertRaises(ValidationError):
                Line.model_validate({**line().model_dump(), key: "invalid"})
