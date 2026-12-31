"""Per-connection undo and validated edits for both Play modes."""
from collections import deque
from copy import deepcopy


class TurnHistory:
    """Capture mutable gameplay data only. Keep clients, locks and callbacks live."""

    def __init__(self, cast, flow, log, player, *, live=False):
        self.stack = deque(maxlen=30)
        self.fields = [
            (cast.world_state, ('qualities', 'flags', 'relationships', 'entity_positions')),
            (cast.location_manager, ('_player_location', '_entity_locations')),
            (cast.state_manager, ('_history', '_conversation_history', '_conversation_turns')),
            (cast.landmark_manager, ('current_landmark_id',)),
            (cast.storylet_manager, ('_completed_storylets', '_completed_activations')),
            (cast.director.goal_tracker, ('current_goal', 'goal_history')),
            (cast.director, ('instruction_history',)),
            (flow, ('_current_storylet_id', '_current_landmark_id')),
            (log, ('_log_entries',)),
        ]
        self.fields.extend((story, ('times_triggered', 'last_triggered_turn'))
                           for story in cast.storylet_manager.storylets.values())
        self.stories = cast.storylet_manager
        self.player = player
        self.active = 'scene' if live else 'current_storylet'
        self.fields.append((player, ('history', 'expressions', 'round', 'turn') if live else (
            'current_turn', 'storylet_turn_count', 'storylet_start_turn', 'landmark_start_turn',
            'effect_trends', 'accumulated_delta', '_latest_player_input', 'game_ended')))

    def save(self, cursor):
        # cursor indexes the browser transcript. Never accept game data on undo.
        story = getattr(self.player, self.active)
        values = [[getattr(obj, key) for key in keys] for obj, keys in self.fields]
        self.stack.append((cursor if type(cursor) is int and cursor >= 0 else 0,
                           story.id if story else None, deepcopy(values)))
        return {'type': 'undo_depth', 'depth': len(self.stack)}

    def restore(self):
        if not self.stack:
            return {'type': 'error', 'message': '没有可以回退的操作。'}
        cursor, story_id, values = self.stack.pop()
        for (obj, keys), saved in zip(self.fields, values):
            for key, value in zip(keys, saved):
                setattr(obj, key, value)
        setattr(self.player, self.active, self.stories.get(story_id))
        return {'type': 'restored', 'cursor': cursor, 'depth': len(self.stack)}


def edit_world(world, schema, change):
    """Apply one declared field without overwriting simultaneous engine changes."""
    if not isinstance(change, dict):
        return False
    group, key, value = (change.get(name) for name in ('group', 'key', 'value'))
    if group not in ('qualities', 'relationships', 'flags') or not isinstance(key, str):
        return False
    definition = next((d for d in schema.get(group, [])
                       if isinstance(d, dict) and d.get('key') == key), None)
    if definition is None:
        return False
    if group == 'flags':
        initial = definition.get('initial', False)
        if type(initial) in (int, float):
            if type(value) not in (int, float):
                return False
        elif type(value) is not type(initial) or type(value) not in (str, bool):
            return False
        world.set_flag(key, value)
    else:
        if type(value) not in (int, float):
            return False
        if not definition.get('min', 0) <= value <= definition.get('max', 10):
            return False
        getattr(world, group)[key] = value
    return True


def debug_reply(world, schema, change):
    if not edit_world(world, schema, change):
        return {'type': 'error', 'message': '无效的世界状态修改。'}
    return {'type': 'debug_state', 'world_state': {
        'qualities': world.get_all_qualities(), 'flags': world.get_all_flags(),
        'relationships': world.get_all_relationships(),
    }}
