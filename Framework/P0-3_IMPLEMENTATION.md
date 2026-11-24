# P0-3：角色动作执行闭环

## 改动与行为

此前 CharacterAgent 输出 `walk_to[kitchen]`，OutputParser 接受 `[trip][walk_to][kitchen]`，且解析器没有被引擎调用。旧解析逻辑还会把已知地点、物品 ID 当成下一个动作而漏掉参数。角色动作只显示在聊天里，没有改变位置。

现在的链路：CharacterAgent 原始动作提案 → 当前计划版本校验 → OutputParser 严格解析和库校验 → ActionExecutor 在副本上顺序执行 → 整组通过后提交 LocationManager 与 WorldState → 发布已执行动作、对话历史和 WebSocket 位置快照。

- 统一格式 `walk_to[kitchen]pick_up[bottle]give[bottle][player]happy`，兼容旧括号格式。角色 ID 由引擎指定，模型不能指定另一个执行者。
- 不再由 CharacterAgent 正则过滤掉未知动作或丢弃 give 的第二参数。非法提案由执行器完整拒绝，避免“模型提案的一部分被悄悄当成成功”。
- `walk_to` 校验存在的地点和邻接关系；只允许同地点或直接相邻地点，不自动寻路。
- `pick_up` 校验可拾取属性及物品位置；`put_down` 要求持有该物品，放在序列执行到该步时的角色位置。
- `give[prop][recipient]` 要求持有物品、接收者有效、双方同地，不能传给自己。物品 entity_positions 的值可以是地点、角色 ID 或 player，表示落点/持有人。
- `look_at` 校验当前可见范围；`pour` 校验物品在手中或同地，暂不模拟液体数量。其他已注册表演动作只生成动作记录，不虚构世界状态变化。
- 全组动作在快照上校验，任何一步失败都不提交中间移动。失败原因写入后续上下文及 pipeline_event，前端旁白提示动作未完成；失败动作不会写为已执行动作。
- 引擎在 `_plan_lock` 内完成版本校验与动作提交。已过期角色响应不会执行任何动作；重复节拍 token 不会重复拿取/移动。
- 成功位置变更复用现有 state_change → state_update/location_info WebSocket 消息，不要求前端协议升级。Director 的角色位置参数只传角色，避免将物品误当成演员。
- LocationManager 查询只使用运行时实体位置，不再把静态配置中的旧位置实体加回来。初始化与重新加载会清空旧空间状态。
- 内置场景和网页场景都初始化角色/物品位置并同步 WorldState，网页 CharacterAgent 使用真实的场景动作、表情、地点和物品库。角色能看到自己持有的物品。
- 玩家移动也同步 WorldState.entity_positions；本阶段不通过 NPC 移动直接强制 Storylet 切换，后续规划和输入分析能读取真实位置。

## 场景配置

物品初始位置取自 location_library[].props，例如：

```json
{"id":"kitchen", "label":"厨房", "adjacent":["living_room"], "props":["bottle","wine_glass"]}
```

角色优先使用地点 characters 中的显式安排，其次使用角色 default_location，最后回退玩家起点。内置晚餐派对与新建默认数据已补齐物品起点。已有保存项目不自动迁移，缺少物品位置时会拒绝拾取，而不是凭空生成物品。

## 验证

在 prototype 目录运行：

```powershell
./.FacadeRemake/Scripts/python.exe -m unittest discover -s tests -q
```

2026-11-11：44 项测试全部通过，其中新增 12 项 P0-3 测试。覆盖新旧格式、已知 ID 参数、移动拾取返回递物、移动后放下、不可达地点/不存在 ID/未持有/不可拾取/异地递物/未知动作/伪造角色的整组回滚、静态实体残影、重新加载、场景库接入、成功后的下一次上下文、失败反馈、打断、重复执行及 WebSocket 实际 location_info。

Python compileall 和 git diff --check 也通过。WebSocket 验证使用会话适配器与 Mock socket；本轮没有重跑浏览器端到端交互。

## 限制

这仍是离散位置/物品持有模型，不是物理、碰撞或动画系统。自然语言台词可能宣称动作完成而动作实际被拒绝；当前用明确失败旁白纠正，并给下一次生成反馈，不额外调用模型重写台词。模型不保证每次生成合法动作，整组原子拒绝可能使其他本可执行的动作一起取消。自定义动作除已实现的空间语义外不修改世界。角色离场后的发言/听众管理仍属后续工作。

真实模型验证：内置场景 Grace 初始在厨房，前两次生成涉及异地 look_at[player]，均被拒绝且未提交位置。将测试初始状态明确设为 Grace/player 同在 living_room 后，模型生成 look_at[player]walk_to[kitchen]sad；执行结果为 grace 的 move effect 指向 kitchen，LocationManager 与 WorldState 均确认 kitchen。模型提案与环境校验的成功/失败两条路径都得到实际验证。
