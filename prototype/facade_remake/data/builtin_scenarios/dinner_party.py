"""晚餐派对演示场景"""
import json
from pathlib import Path

from config.scenario_schema import (
    ScenarioConfig, ActionEntry, ExpressionEntry, PropEntry, LocationEntry,
    CharacterConfig, NarrativeGoal, SceneConstraints, WorldStateDisplayConfig
)


_TEMPLATE = json.loads(Path(__file__).resolve().parents[1].joinpath("dinner_party_template.json").read_text(encoding="utf-8"))

DINNER_PARTY_SCENARIO = ScenarioConfig(
    id="dinner_party",
    name="晚餐派对的秘密",
    setting_name="Trip & Grace 的晚餐派对",
    setting_description="一位老朋友来家里做客，但这顿饭暗流涌动...",
    conflict_summary="Trip 和 Grace 因装修问题出现裂痕，表面和谐下危机四伏",
    
    action_library=[
        ActionEntry("walk_to", "走到", "移动到目标地点", ["target_location"]),
        ActionEntry("pick_up", "拿起", "拾取物品", ["prop"]),
        ActionEntry("put_down", "放下", "放下物品", ["prop"]),
        ActionEntry("give", "递给", "将物品递给某人", ["prop", "target"]),
        ActionEntry("gesture", "手势", "做出手势", ["gesture_type"]),
        ActionEntry("look_at", "看向", "注视目标", ["target"]),
        ActionEntry("sit_down", "坐下", "坐下", []),
        ActionEntry("stand_up", "站起来", "站立", []),
        ActionEntry("pour", "倒", "倒饮料", ["prop"]),
        ActionEntry("sigh", "叹气", "叹气", []),
        ActionEntry("laugh", "笑", "笑", []),
        ActionEntry("say", "说话", "说出对话内容，触发唇形动画", ["dialogue"]),
        ActionEntry("pause", "停顿", "停顿思考", []),
    ],
    
    expression_library=[
        ExpressionEntry("neutral", "中性", "neutral"),
        ExpressionEntry("happy", "开心", "smile"),
        ExpressionEntry("sad", "难过", "sad"),
        ExpressionEntry("angry", "生气", "angry"),
        ExpressionEntry("thinking", "思考", "thinking"),
        ExpressionEntry("embarrassed", "尴尬", "embarrassed"),
        ExpressionEntry("smirk", "得意", "smirk"),
        ExpressionEntry("confused", "困惑", "confused"),
    ],
    
    prop_library=[
        PropEntry("wine_glass", "酒杯"),
        PropEntry("bottle", "酒瓶"),
        PropEntry("plate", "盘子"),
        PropEntry("napkin", "餐巾"),
        PropEntry("cushion", "靠垫"),
    ],
    
    location_library=[
        LocationEntry("living_room", "客厅", adjacent=["kitchen", "dining_room", "balcony"], props=["cushion"]),
        LocationEntry("kitchen", "厨房", adjacent=["living_room"], props=["bottle", "wine_glass"]),
        LocationEntry("dining_room", "餐厅", adjacent=["living_room"], props=["plate", "napkin"]),
        LocationEntry("balcony", "阳台", adjacent=["living_room"]),
    ],
    
    characters=[CharacterConfig(
        id=c["id"], name=c["name"], identity=c["identity"], personality=c["personality"],
        background=c["background"], secret_knowledge=c["secret_knowledge"], ng_words=c["ng_words"],
        default_location="living_room",
    ) for c in _TEMPLATE["characters"]],

    narrative_goals=[
        NarrativeGoal(
            id="ng_1",
            name="开场寒暄",
            description="角色们进行开场寒暄，营造表面和谐的氛围",
            beats=[],
        ),
        NarrativeGoal(
            id="ng_2",
            name="冲突铺垫",
            description="通过对话逐渐揭示角色间的紧张关系",
            beats=[],
        ),
        NarrativeGoal(
            id="ng_3",
            name="秘密揭露",
            description="关键秘密被揭露，冲突升级",
            beats=[],
        ),
    ],
    
    world_state_schema={
        "qualities": [q["key"] for q in _TEMPLATE["world_state_definition"]["qualities"]],
        "flags": [f["key"] for f in _TEMPLATE["world_state_definition"]["flags"]],
    },

    scene_constraints=SceneConstraints(
        location_description="公寓客厅，三个大学好友（Trip、Grace、玩家）在做客聊天",
        forbidden_actions=["离开", "暴力", "亲密行为"],
        forbidden_targets=[],
        can_leave_location=False,
        allowed_props=["wine_glass", "bottle", "plate", "napkin"]
    ),
    
    world_state_display=WorldStateDisplayConfig(
        quality_displays=[
            {"key": "tension", "label": "张力"},
        ],
        flag_displays=[
            {"key": "trip_confessed", "label": "Trip 坦白"},
            {"key": "grace_exposed", "label": "Grace 暴露"},
            {"key": "player_mediated", "label": "玩家调解"},
        ]
    ),

    storylets=_TEMPLATE["storylets"],
    landmarks=_TEMPLATE["landmarks"],
)
