# P0-2：角色动态上下文接入

本阶段保留现有 Director → BeatPlan → CharacterAgent 流程，不增加记忆模块、Agent 或动作执行机制。

## 根因

CharacterAgent 虽然接收 world_state、director_instruction 和 forbidden_topics，但原提示词只使用静态角色档案、节拍和最近 15 条对话。动态关系、当前状态和阶段约束未进入最终 LLM 请求。直接传入全量 WorldState 或全局 narrative_goal 又会引入未公开秘密。

## 实现

- CharacterAgent 每次生成时创建独立上下文快照，将可感知状态、导演表演指导和当前阶段禁谈话题写入实际提示词。
- 状态使用默认拒绝的投影规则。兼容旧场景时只开放 tension 和当前角色的 `<id>_comfort`；未声明的 flags、relationships 和其他 qualities 均不公开。显式 visible_to 覆盖默认值。
- GameEngine 使用 LocationManager 的实时位置构建输入快照；角色只获得自身及同地点实体的位置。自身位置未知时不猜测。地点库保留地图信息，移除初始角色/物品占位描述，避免与动态位置相互矛盾。
- 全局剧情目标和 director_note 不再传给角色。Director 仍获取完整叙事目标，角色获取 beat 意图、tone，以及可选 content.character_instructions[角色ID]。
- 角色自身 secret_knowledge 保留；不拼接其他角色档案或 shared_context。最近 15 条公开对话仍保留。
- 阶段 forbidden_topics 按字面量、不区分大小写检查公开台词和动作，角色 ng_words 保持原有正则规则。最多初次生成加 3 次重试，耗尽后输出空台词及 pause[]，不放行违规结果。阶段话题只对当前调用生效，不污染角色配置。
- 前端变量类型添加可选 visible_to；WebSocket 消息格式不变。内置 Python schema 同时兼容旧字符串列表和带可见性元数据的字典条目。

## 配置方式

前端导入 JSON 的 world_state_definition，或 Python ScenarioConfig.world_state_schema，可声明：

```json
{
  "qualities": [
    {"key": "tension", "initial": 0, "visible_to": ["*"]},
    {"key": "anxiety", "initial": 2, "visible_to": ["grace"]}
  ],
  "flags": [
    {"key": "public_event", "initial": false, "visible_to": ["*"]},
    {"key": "private_event", "initial": false, "visible_to": []}
  ],
  "relationships": [
    {"key": "grace_player", "initial": 0, "visible_to": ["grace"]}
  ]
}
```

`["*"]` 表示公共，角色 ID 列表表示指定角色可知，`[]` 表示隐藏。变量是否出现在玩家 UI 上，不等于 NPC 有权知道它。不要给私密事实标记公共权限。暂未新增编辑器可见性控件，使用 JSON/场景配置即可。

可选角色指导放在 Storylet.content 中：

```json
{"tone": "tense", "character_instructions": {"grace": "保持克制，用短句回应玩家。"}}
```

该字段必须是面向角色、不会透露他人秘密的指导。不要复制包含秘密的全局剧情说明。

## 验证与边界

在 prototype 目录用项目虚拟环境运行：

```powershell
./.FacadeRemake/Scripts/python.exe -m unittest discover -s tests -q
```

新增测试通过记录 Mock LLM 实际收到的 prompt 验证：状态与关系更新、指导和历史传递、角色间私密变量隔离、未知位置、显式拒绝、阶段禁谈的重试/耗尽/解除、内置与网页配置接入，以及引擎使用实时位置且不转发全局秘密。

本阶段是数据范围控制与上下文接线，不是完整认知/保密系统：

- 全局字符串对话历史尚无地点和听众元数据，沿用现有“公开对话”约定；无法证明离场角色只记得亲耳听到的内容。
- Director 生成的自然语言 intent、作者编写的角色指导和角色档案仍可能夹带不当事实。已约束 Director，但没有语义级秘密检测器。
- 禁谈字面量不能识别所有同义改写、翻译或暗示。内置英文标签（如 affair）不能保证拦截对应中文表达；作者应提供需要限制的表达，并进行语义评估。
- 没有在本次测试中调用真实模型或重跑浏览器；Mock 证明上下文和控制路径，不证明模型人格、回答质量或秘密防泄漏的语义保证。
- 动作真正更新世界状态仍属于 P0-3，其他 LLM 错误/格式治理属于 P0-4。

验证结果（2026-11-10）：27 项测试全部通过（含新增 10 项 P0-2 测试），Python compileall 与 git diff --check 通过。

## 对话受话者修复（2026-11-10）

网页反馈：Grace 对玩家说“我还以为你把我们这地址弄丢了”，Trip 却以玩家身份回答“这地方我闭着眼都能开回来”。根因是执行 Beat 后历史仅保留角色名和台词，丢失 addressee；当前 Beat 的 addressee 无法替代上一句的受话者。

修复：StateManager 新增结构化发言记录（speaker/addressee/dialogue/actions），在成功提交角色输出时与文本历史一起写入。Director 接收 `grace -> player: ...` 格式历史，CharacterAgent 接收最近 15 条结构化记录，明确区分当前说话对象与历史台词指代。旧版未标注记录保持 unknown，不猜测其受话者。记录不包含 thought；读取返回深拷贝，reset 同时清空两种历史。WebSocket 对外格式保持不变。

验证：32 项回归测试通过，新增 5 项覆盖受话者保存、旧历史兼容、player/trip/all/unknown 区分、Director 上下文及引擎连续角色生成链路。配置模型对同一问题片段进行 3 次真实回放，Trip 均保持主人身份，没有替玩家回答地址问题。原始结果保存在 addressee_replay_results.json。这是针对性验证，不是对所有自然语言指代错误的零错误保证。
