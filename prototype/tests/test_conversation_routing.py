"""Regression for Grace greeting the player and Trip answering as the visitor."""
import unittest
from unittest.mock import AsyncMock, Mock
from test_p0_input_flow import engine_fixture
from facade_remake.agents.character_agent import CharacterAgent, CharacterOutput
from facade_remake.agents.director import DirectorAgent
from facade_remake.core.state_manager import StateManager

GREETING = '哟，稀客啊。好久不见，我还以为你把我们这地址弄丢了呢。'


class ConversationRoutingTests(unittest.IsolatedAsyncioTestCase):
    def test_history_preserves_recipient_and_reset_clears_metadata(self):
        state = StateManager()
        state.append_dialogue_turn('grace', 'player', GREETING, 'look_at[player]')
        self.assertEqual(state.get_conversation_history(), [f'grace -> player: {GREETING} | 动作: look_at[player]'])
        turns = state.get_conversation_turns()
        turns[0]['addressee'] = 'trip'
        self.assertEqual(state.get_conversation_turns()[0]['addressee'], 'player')
        state.reset()
        self.assertEqual(state.get_conversation_turns(), [])
        self.assertEqual(state.get_conversation_history(), [])

    def test_legacy_entries_do_not_invent_recipient(self):
        state = StateManager()
        state.append_conversation_history('grace: hello')
        self.assertEqual(state.get_conversation_turns()[0]['addressee'], 'unknown')

    async def test_character_prompt_distinguishes_past_and_current_addressee(self):
        llm = Mock()
        llm.structured_completion = AsyncMock(return_value=CharacterOutput(thought='', dialogue='看看这吧台。', action=''))
        for target in ['player', 'trip', 'all', 'unknown']:
            with self.subTest(target=target):
                agent = CharacterAgent(llm, 'trip')
                await agent.generate_response('', {}, {}, beat_intent='Trip 展示装修', addressee='player',
                    conversation_turns=[{'speaker': 'grace', 'addressee': target, 'dialogue': GREETING}])
                prompt = llm.structured_completion.call_args.args[0]
                self.assertIn(f'"addressee": "{target}"', prompt)
                self.assertIn('【当前说话对象】player', prompt)
                self.assertIn('你只扮演 trip', prompt)
                self.assertIn('不能以受话者身份代答', prompt)

    def test_director_receives_addressed_history(self):
        state = StateManager()
        state.append_dialogue_turn('grace', 'player', GREETING)
        llm = Mock()
        llm.chat_completion.return_value = '[{"speaker":"trip","addressee":"player","intent":"Trip 展示装修"}]'
        DirectorAgent(llm).generate_beat_plan({}, {}, state.get_conversation_history())
        messages = llm.chat_completion.call_args.args[0]
        self.assertIn('grace -> player:', messages[1]['content'])
        self.assertIn('不能改写上一句', messages[0]['content'])


class EngineRoutingTests(unittest.IsolatedAsyncioTestCase):
    async def test_executed_grace_beat_keeps_target_for_trip(self):
        engine, loop, grace = engine_fixture()
        grace.generate_response.return_value = dict(dialogue=GREETING, actions='look_at[player]', thought='private')
        await engine._generate_character_response('grace', '', {}, addressee='player')
        trip_llm = Mock()
        trip_llm.structured_completion = AsyncMock(return_value=CharacterOutput(thought='', dialogue='看看这吧台。', action=''))
        engine.register_character_agent('trip', CharacterAgent(trip_llm, 'trip'))
        await engine._generate_character_response('trip', '', {}, beat_intent='Trip 展示装修', addressee='player')
        prompt = trip_llm.structured_completion.call_args.args[0]
        self.assertIn('"speaker": "grace", "addressee": "player"', prompt)
        self.assertIn(GREETING, prompt)
        self.assertNotIn('private', prompt)
        self.assertEqual(engine.state_manager.get_conversation_turns()[-1]['speaker'], 'trip')
        loop.stop()
