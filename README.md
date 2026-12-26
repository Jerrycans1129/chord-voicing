# Voicing · 和弦转位训练 · v0.12.0

面向实体钢琴或电子键盘的视觉训练工具。纯 HTML/CSS/JavaScript，无外部依赖、在线字体或远程资源；构建时校验练琴提示语并注入提交编号与缓存标识。支持安装为 PWA，并在首次加载、缓存完成后离线训练。

## 启动

```sh
npm start
```

默认监听 `0.0.0.0:8000`，终端显示本机与局域网地址。可用 `PORT=8001 npm start` 更换端口。手机/平板和电脑连接同一 Wi-Fi 后可访问 LAN 地址；电脑须保持运行。服务只提供 dist 中指定的应用文件，不暴露项目目录。请在可信本地网络使用。

## 训练与闯关

所有模式共用 **F2–E6** 参照键盘（K），中央 C 为 C4。单音目标和和弦根音限定在 **B2–B5**。同一演奏位置在手型学习、专注训练和闯关中对齐同一个琴键，收起键盘后音轨和标签位置保持不变。区域、界线和标签的别名见[中英术语表](#中英术语表)。

键盘共有 28 个白键和 20 个黑键。根音范围两端各留三个白键的宽度，和弦的其他组成音可以使用这些琴键。例如 B 大三和弦第二转位可以出在 F♯2–B2–D♯3 或 F♯5–B5–D♯6。请按标签指定的位置弹奏。自由训练、统计明细和薄弱项重练沿用相同的键位。

属九、小九、大九使用**最低可用根音八度 B2–A♯3**。例如 B9 必须弹 B2，C9 必须弹 C3，其余四音可以跨八度。加九（add9）和小加九（m(add9)）仍按密集排列的位置判定。

### 主页入口

主页从上到下是「学习」「训练」「闯关」三条同步横向滚动的路线。松手后惯性减速，再次按下可停止，滚动不吸附也不改变选中节点。同一阶段的节点上下对齐，竖直虚线分隔阶段。主页「训练」始终可用，点击后直接打开 30 分钟专注训练设置。题库取自当前所选节点，未选择时使用推荐节点。推荐位置按阶段先练后闯，依次寻找第一个未完成的训练节点或未满三星的 Level。全部达成时定位到 Level-6。任意节点均可自行进入。

| 入口 | 可做的练习 |
| --- | --- |
| 学习（21 个节点） | 选中后点击「学习」可进入单音或 20 种和弦的学习页。手动切换标题可学习另一性质。「30分钟专注训练」覆盖所选节点的全部根音及适用位置。 |
| 训练（10 个节点） | 3 个黑键分组、5 个三和弦手型组和 2 个七和弦组。选中后点「学习」直接进入本组手型学习。点「训练」可查看训练范围及开始本组专注训练。 |
| 闯关（6 个 Level） | 选中后点「学习」直接进入整关手型学习。点「训练」可查看范围并按整关题库专注训练。点「闯关」通过 MIDI 检查后开始限时 10 分钟的计星闯关。正式闯关时，单音 Level-1 固定 90 BPM，和弦 Level-2 至 Level-6 固定 120 BPM。 |
| 右上角报表与自由训练 | 按和弦名称与转位选至少 4 项，可搜索、筛选或选当前范围内历史正确率最低的 12 项。选好后点「训练」直接打开设置。属九、小九、大九的各根音仅占一个跨列标签。 |

训练节点在一场完整题库专注训练的有效计时达到 30 分钟时标记完成。计时归零后仍在补弹末题时退出，也算完成。全部 37 个节点的右下角圆点分别展示该节点最近一次完整专注训练的下界独立弹对率。闯关节点的圆点和历史最佳星级独立更新，可以同时显示。两种学习模式、自由训练及正式闯关均不更新圆点。低于 60% 为红色，和弦达到 95%、单音达到 90% 为绿色，中间为黄色。未变更节点的训练圆点与闯关最佳沿用原记录。未完成或该次没有有效计分题时无圆点，有效题全得零分时显示红点。提前退出和薄弱项重练各自显示统计，只有原节点的完整训练能更新其完成记录。

单音学习覆盖全部 12 个键。第一阶段依次推荐「2个黑键」「3个黑键」「5个黑键」和 Level-1「全部12个键」。原「7个白键」独立关卡已移除，白键仍在单音学习与 Level-1 中出现。

### 核心三和弦

| 训练节点 | 和弦（黑键根音同时包含升号和降号拼写） | 位置 | 手型数 | 拼写题项数 |
| --- | --- | --- | ---: | ---: |
| 全白全黑 | C、Dm、Em、F、G、Am、E♭m、G♭ | 全部 | 24 | 30 |
| 原位 | D♭、D♭m、E♭、G♭m、A♭、A♭m、Cm、D、E、Fm、Gm、A | 原位 | 12 | 18 |
| 白加黑 | Cm、D、E、Fm、Gm、A | 第一、第二转位 | 12 | 12 |
| 黑加白 | D♭、D♭m、E♭、G♭m、A♭、A♭m | 第一、第二转位 | 12 | 24 |
| B和B♭ | B、Bm、B♭、B♭m | 全部 | 12 | 18 |

五组紧接 Level-2，共覆盖 72 个手型和 102 个独立拼写题项。Level-2 从这些拼写题项均衡抽题，按本场表现增加强化机会，专注训练还使用逐题历史记录。例如「白加黑」中的 D 大三和弦只练第一、第二转位。

### 七和弦

Level-3 包含属七、小七、大七和小大七。大三和弦加小七度或大七度得到 C7、Cmaj7 这样的和弦，小三和弦加小七度或大七度得到 Cm7、CmMaj7 这样的和弦。七度均从根音计算。

「远端」和「近端」指密集排列中七音与根音在琴键上的距离。原位的七音在根音上方 10 或 11 个半音。三个转位中的七音都在根音下方 1 或 2 个半音。

| 训练节点 | 位置 | 以 CmMaj7 为例（从低到高，七音加粗） | 手型数 | 拼写题项数 |
| --- | --- | --- | ---: | ---: |
| 7音在远端 | 原位 | C–E♭–G–**B** | 48 | 68 |
| 7音在近端 | 第一、第二、第三转位混练 | E♭–G–**B**–C、G–**B**–C–E♭、**B**–C–E♭–G | 144 | 204 |

手型学习和专注训练共用所选节点的拼写、转位和可用八度。每组都包含四种七和弦的全部 12 个根音，黑键根音保留升降号两种拼写。两组合计覆盖 Level-3 的 192 个手型和 272 个独立拼写题项。若想单练某个转位，可进入自由训练，按转位筛选后选题。Level-5「核心和弦综合」合并 Level-2 和 Level-3，Level-6「基础和弦综合」再加入 Level-4 的六种色彩和弦。

以 60 BPM 连续专注训练 30 分钟，扣除开场四拍，最多可答 449 题。按每 10 题中 7 题均衡抽取的规则，无需补弹或重演时，「7音在近端」最迟在第 294 题（19 分 40 秒）覆盖全部 204 个拼写题项。这里按拼写和转位计数，不区分八度。补弹后的预备拍和查看答案后的重演都会占用训练时间。

升级后，「7音在远端」沿用原位的完成记录和正确率。「7音在近端」从未完成开始。旧版三个独立转位节点和更早的八个分组节点的完成记录与正确率仍保留在本机，主页不再显示。逐题历史和闯关星级继续沿用。

### 学习与专注训练

选中任意节点后，主页「学习」按钮点亮。选中闯关节点时，「学习」「训练」「闯关」三个按钮同时可用。仅有推荐节点、尚未选中时，只有「训练」可用。

**学习路线的单音与和弦识别**可在没有 MIDI 设备时浏览。单音独立显示。和弦标题按主页顺序横排，不首尾循环。可点选名称、按左右方向键或横向拖动跨越多项。按下后全部清晰，松手后惯性滑动，停稳时居中选中，其他名称模糊。退出学习后，主页同步选中当前类别。

**训练和闯关路线的手型学习**需要连接 MIDI 设备。按所选节点的拼写和转位均衡洗牌，每个题项在合法八度间轮换。可用八度多的根音不会因此增加出题次数。每次进入默认静音，可在查看答案时打开节拍器，开关与专注训练分开。手型学习不限时，无倒计时、得分、正确率和错题加权，不读写逐题历史，不改变训练圆点、闯关星级或推荐进度。退出后主页保留当前节点的选中状态。

#### 如何换题

**手型学习首题**只显示标签 A，下边缘贴在上界线（L1）。没有预备拍，可以一直等。弹错时 A 标红，弹齐正确的音后立即带动整列下降，后续标签同步淡入。若已开启节拍器，第一拍从此刻开始。下降期间只识别 A。

**交接时刻**，标签 A 到达下界线（L2），下一标签 B 同时到达 L1。手型学习每次都冻结，专注训练仅在 A 未弹对时冻结。冻结时整列停住，A 和已有的 B 保持可见，标签 C 及更后面的标签立即开始淡出，持续 180 毫秒。K 保持收起，动画期间即可弹奏。

为区分重复弹奏和换题，A 和 B 可以有共有音，但各自至少有一个对方不含的实际琴键。若两题键位完全相同，或一题包含另一题的全部键位，系统会为 B 选择其他合法八度，保留和弦名称和转位。例如 Csus2 原位和 Gsus4 第一转位都能弹成 C4–D4–G4，在手型学习中相邻出现时会错开八度。专注训练和正式闯关不受此限制。

- 手型学习冻结后，可以反复弹 A 或直接弹 B。弹对 A 保持或恢复正常颜色，清空本轮 A 和 B 的累计，等待再次弹奏。弹错 A 立即标红，不弹或缺音不因等待而变色。
- 完整弹对 B 后，A 按同样的错音规则变红并在 180 毫秒内淡出。B 立即带动整列下降，C 及后续标签从原位置淡入。B 触底后可以反复练习 B，或弹下一题继续。
- 和弦可逐音弹奏。每次换题都要重新按下共有音。延音踏板和一直按住的键不会自动计入下一题。
- 专注训练冻结后只识别 A。补弹正确后，A 红色淡出，后续标签从预备拍开始淡入，四拍后进入 B。若已到末题，按计时结束规则收尾。

#### 冻结时查看答案

| 操作 | 专注训练 | 手型学习 |
| --- | --- | --- |
| 点击演奏区 R2（含 L1）或按空格 | 查看 A | 查看 A |
| 点击出题区 R1 | 无响应 | 首题等待时查看 A，触底冻结后查看 B |
| 展示答案时轻点画面（包括 K）或按空格 | 从 L1 预备四拍，重演 A | 首题等待时回到 L1，触底后回到 L2。保留原颜色，无预备拍 |
| 左上角退出图标 | 结算本次训练 | 返回主页，保留当前节点 |

预备和下降期间轻点画面或按空格不会暂停。两种模式均已取消上滑回看。单次移动超过 8 CSS 像素即忽略，不触发轻点。退出图标在预备、下降、冻结及查看答案时均可使用。

两种模式查看答案时，K 开始升起的同时，其余可见标签开始淡出。K 升降各用 250 毫秒，标签淡入和淡出各用 180 毫秒。查看 A 时，A 留在或退回 L1。手型学习查看 B 时，B 保持原位，K 到位后显示 B 的答案。关闭答案时，手型学习恢复原先的等待或冻结状态。专注训练重新预备四拍，后续标签从第一拍开始淡入。

展示答案期间可用实体 MIDI 试弹本场题库，名称按拼写和转位匹配，多项命中时逐行展示，正在查看的题排在最上方。松开全部组成音或按下非组成音会清除名称，组成音的其他八度仍有效。完整识别后清除其他候选的残留累计，保留继续扩展和弦的可能，例如 C 加 B♭ 得到 C7。试弹不换题、不计分，关闭答案时清空试弹累计。

查看答案时可调整速度、节拍器或进入系统设置。单音可调 30–120 BPM，和弦可调 40–180 BPM。两者默认 90，步进 10，在本次使用期间分别记住速度。手型学习和专注训练共用对应类型的速度。专注训练节拍器默认开启。

### 训练统计与重练

自然完成或中途退出后，先展示随机练琴提示语，下方显示「训练得分XX，点击屏幕继续」。琴键在 250 毫秒内升起，已升起时保持原位。轻点屏幕任意位置、按回车或空格进入明细。

明细按拼写、转位和八度分别统计，只列本次已计分且正确率低于 100% 的位置。已结算的漏弹计零。最低项贴上界线，向上正确率依次升高，同率项随机排列。全部正确和无有效成绩分别提示，均可退出或全部重练。

上下拖动时收起答案，松手后惯性减速，位于上界线或其上方的最近标签向下吸附，停稳后显示对应答案。也可使用滚轮，或聚焦明细后按上下方向键。实体 MIDI 在琴键上提供实时反馈，当前统计标签由明细位置决定。

左上角「退出」返回主页。「全部重新训练」始终使用最初的完整题库。「低正确率重新训练」收集本场下界独立弹对率低于门槛的具体位置，和弦门槛为 95%，单音门槛为 90%。达到门槛及没有有效成绩的位置均排除。一个位置也可开练，没有薄弱项时按钮置灰。两种重练均沿用当前速度和节拍器设置。闯关另有全屏成绩页，显示节点、时长、得分和星级。

## 时间轴与判定

手型学习弹对首题即开始下落。专注训练开场时首题标签贴在上界线上方，原地预备四拍（3、2、1、GO!），下一拍进入演奏区。闯关开场标签下落八拍，最后四拍显示提示。和弦四拍一题，单音一拍一题，节拍器每四拍一个重拍。A 到下界与 B 到上界是同一时刻。闯关和正常通过的专注训练在此刻切换判定对象，此前的按键只归 A，压线起只归 B。专注训练中 A 未通过时，按键继续用于纠正 A。手型学习则从此刻起接受 A、B 两题的按键。只有闯关开场和专注训练四拍预备的末尾保留一个三十二分音符的提前输入。

新 Note On 可按任意顺序累计组成音。Note Off、力度 0、踏板和未松手的重复 Note On 不产生答案。非目标音清除本轮匹配。弹齐时仍按着外音也会清空本轮累计，须完整重弹才能恢复。弹齐后松手保留正确状态。专注训练和闯关中，和弦弹错音立即标红，首拍结束时仅缺音标黄，窗口中弹齐即恢复中性色，触底仍未对标红。首拍检测早于第二拍起点的按键。单音在拍内保持中性色，只在触底时检测一次，错音或漏弹标红。密集排列题要求指定八度和转位。

add9 的九音折入同一八度，保留三音。以 C 为例，四个位置依次是 D3–E3–G3–C4、E3–G3–C4–D4、G3–C4–D4–E4、C4–D4–E4–G4。生成密集排列题时，所有组成音都须落在 F2–E6 内。

sus2 与 sus4 的部分配音会出现相同实际琴键，例如 Csus2 与 Gsus4；保留题目指定的和弦身份及独立薄弱项。

训练和手型学习冻结时节拍器停止，可以无限等待，不会自动亮出答案。专注训练的 30 分钟包含预备拍、标签下降和已结算题的重新演奏。冻结等待、查看答案和系统中断期间倒计时停止。查看答案和补弹都不改变首次结算的题分、历史和错题权重。闯关持续下落，点击画面或按空格可暂停，暂停时不展示答案。

闯关到时立即结算，恰好在截止时关闭的题计入。训练仅生成预计能在归零前触上界线的标签，归零时仍未触线的淡出并排除，即使有提前输入。归零前已触线的末题继续到下界线，弹对后结束，收尾不增加统计时长。末题的最后一拍完整播放，节拍器在排程时即排除下一题的起拍。末题冻结时仍可查看答案和重练。因设备断线无法可靠判定的题排除。

## 开发者规则

| 题目 | 题分（百分制） |
| --- | ---: |
| 和弦首拍弹齐，从首次弹齐起一直正确直到下界 | 100 |
| 和弦下界弹对，首拍后才弹齐或弹齐后出现过错音 | 95 |
| 单音下界弹对 | 100 |
| 下界仍错或漏弹 | 0 |

- **整场得分**先取有效题的题分平均值。和弦下界独立弹对率不足 95% 时，平均分最高计 89 分。再乘以有效时长占比，最后向下取整。训练规定 30 分钟，闯关 10 分钟，时长占比最高为 1。零道有效题得 0 分。提前退出时，未结算题排除，已结算题保留原分。
- **星级**在 0 分时为零星，1–19 分为半星，在 20、40、60、75、90 分分别达到 1、1.5、2、2.5、3 星。完整和弦场次中，每 100 题有 95 题在末拍补齐即可得 90 分；94 题首拍弹齐、6 题错得 89 分。全场每题满分，闯关 5 分钟退出得 50 分，9 分钟退出得 90 分。提前退出显示参考星级，完成 10 分钟才更新历史最佳。
- **训练明细与历史**按下界独立弹对统计，每题对记 1、错记 0。每个位置的明细包含错弹和漏弹的零分。逐题历史与强化抽题仅记录独立且有实际按键的题，同一项跨八度、节点与模式共享，同音异名独立。旧版四档历史保留原权重。
- **本场薄弱值**逐项从 0 开始，每次独立作答后更新为（原值 + 本题是否失败）/ 2，失败为 1，成功为 0。每 10 题有 7 个均衡位和 3 个强化机会。均衡位从洗牌袋取题，强化要求与同一项上次出现之间至少隔三题，无候选时回到均衡位。更新只影响尚未生成的题。
- **强化抽题**在闯关中仅使用本场薄弱值。训练使用历史薄弱值 + 2 × 本场薄弱值。历史薄弱值在开练时固定，为（历史题数 − 历史题分 + 2）/（历史题数 + 4）。合法八度使用洗牌袋，优先换位置；所选项目仅有同一可用位置时仍可继续。
- **最低 12 项**按表中未取整的历史正确率升序、样本数降序、表格顺序选择。未练项显示「—」且可手选。自动选择替换现有选择，切换筛选条件保留手选结果。少于四项时需手动补选。

例如完整出现 10 题，4 题满分、6 题漏弹，本次正确率为 40%。如这 10 题属于同一项目且此前没有记录，历史正确率为 100%，样本数为 4。

## 数据、MIDI 与离线使用

主页右上角齿轮打开系统设置。齿轮右下角绿点表示已有 MIDI 输入设备连接，红点表示当前没有已连接输入。系统设置直接显示 MIDI 连接信息，可刷新设备或清空本机练习记录。学习路线的识别页在设备断开时显示提示。

### 维护练琴提示语

编辑 [dist/practice-tips.txt](dist/practice-tips.txt)，使用 UTF-8，每行一条，空行忽略。每条最多 48 字，含标点。运行 `npm run build` 检查空文件和超长行。训练及闯关共用提示语，发布后随 PWA 更新离线缓存。旧版浏览器自定义提示语保留在本机，停止读取。

训练得分页按实际换行调整字号。多行提示的末行不足 5 字时尝试缩小字号以减少一行，最低 16px，优先保证最多三行。按 320px 横屏、每行可容纳 16 个全角字计算，三行上限为 48 字。

### 本机记录与离线使用

保留既有节点的专注训练记录、闯关最佳星级及逐题历史。「清空练习记录」要求确认，清除星级、节点完成记录及逐题历史，保留提示语。各浏览器分别保存自己的进度。速度、节拍器和本场薄弱值仅在会话中使用。

Web MIDI 需要支持它的浏览器及 HTTPS 或 localhost。支持多设备、多通道、热插拔、踏板和控制器复位。学习路线的识别页及训练配置允许无设备浏览。手型学习、专注训练和闯关开始或恢复时须有已连接输入。运行中切后台、设备全部断开或转到受限竖屏时，系统暂停进度并停止节拍器，不自动展示答案或额外计零。恢复条件满足后手动继续，或直接退出。切后台清除输入状态。

应用首次联网缓存后支持离线 PWA。主页「载入新版」切换已下载的版本。静态托管前运行 `npm run build`，生成提交编号与离线缓存指纹。功能版本由 package.json 和 scoring.js 同步管理。

## 学习路线的识别规则

学习页在出题区显示和弦名称，下方琴键提供位置参照。完整根音范围有 17 种拼写，对应 12 个音级。七个自然音横排，五组黑键同音异名在相邻自然音之间上下排列。

| 本次操作或命中 | 名称与键位提示 |
| --- | --- |
| 命中当前题库标签 | 在名称原处展示带对应转位背景的训练标签，琴键标出该题的答案。同一组合有多种解释时优先题库标签。 |
| 仅命中和弦 | 用深色背景点亮和弦名称，标出全键盘上的组成音。支持开放排列和重复八度。 |
| 此次无命中 | 保留上次命中或手选的名称、标签及圆点。尚未命中的标签使用浅色背景。 |
| 手动点选名称 | 立即点亮所选名称，并展示全键盘的组成音。 |

例如在大三和弦页，C4–E4–G4 显示 C 原位，E4–G4–C5 显示 C 第一转位，F♯2–B2–D♯3 和 F♯5–B5–D♯6 都显示 B 第二转位。开放排列 C3–G3–E4 只点亮 C 名称。密集排列和单音标签使用题库指定的实际琴键。属九、小九、大九标签要求最低可用根音八度内的指定根音，其余四个组成音可跨八度。黄色圆点表示根音，绿色表示其他组成音。按键和踏板延音另有蓝色实时反馈。

新按键可逐音累计，无检测时限。候选独立记录实际 MIDI 音高，外音重置对应候选的累计。所有仍按住的键都须属于候选。松键时只检查剩余按键组成的完整组合。相近的离键事件合并判定，避免短暂的抬手状态覆盖当前结果。踏板不参与判定。

同音异名联动。手动改选、离开学习、切后台及设备断开都会清理识别中的累计。学习页的识别不写入成绩。

## 中英术语表

### 界面与标签 / Interface and labels

别名用于文档和需求讨论。R 代表区域（Region），L 代表界线（Line），关卡写作 Level-1、Level-2 等。<br>
Aliases are for documentation and discussion. R stands for region and L for line. Write challenge levels as Level-1, Level-2 and so on.

| 别名 / Alias | 中文名称与定义 | English term and definition |
| --- | --- | --- |
| R1 | **出题区**<br>L1 上方显示后续标签的区域。 | **Prompt area**<br>The region above L1 where upcoming labels appear. |
| R2 | **演奏区**<br>L1 与 L2 之间的区域。点击 L1 归入 R2。 | **Performance area**<br>The region between L1 and L2. A tap on L1 counts as a tap in R2. |
| L1 | **上界线**<br>R1 和 R2 的分界线。标签可在此等待、预备或开始下降。 | **Upper boundary**<br>The line separating R1 and R2. A label can wait here, stay for a count-in or begin its descent. |
| L2 | **下界线**<br>R2 的底边。计分模式在标签首次到达此处时结算该题。 | **Lower boundary**<br>The bottom edge of R2. Scored modes grade a question when its label first reaches this edge. |
| K | **参照键盘**<br>屏幕上的钢琴键盘。升起时覆盖 R2，演奏输入来自实体 MIDI 设备。 | **Reference keyboard**<br>The on-screen piano keyboard. It covers R2 when raised. A physical MIDI device supplies the notes. |
| A | **当前标签**<br>本轮正在等待演奏、接受判定或等待纠正的标签。 | **Current label**<br>The label the player is about to play, is playing or is correcting. |
| B | **下一标签**<br>紧随 A 的标签。换题后成为新的 A。 | **Next label**<br>The label immediately after A. It becomes A when the question changes. |
| C | **后续标签**<br>紧随 B 的标签。换题后成为新的 B。 | **Following label**<br>The label immediately after B. It becomes B when the question changes. |

“标签 A、B、C”表示相对次序。音高写作 B2、C4 等，中央 C 为 C4（MIDI 60）。<br>
Labels A, B and C describe relative order. Pitches use octave numbers, such as B2 and C4. Middle C is C4 (MIDI 60).

### 练习模式 / Practice modes

| 中文名称与定义 | English term and definition |
| --- | --- |
| **单音与和弦识别**<br>自由弹奏或选择名称，查看音名、转位和键位。 | **Note and chord recognition**<br>Play freely or select a name to explore notes, inversions and keys. |
| **手型学习**<br>不限时、不计分。弹对首题启动，之后可重复当前题或弹下一题。 | **Hand shape learning**<br>Untimed, unscored study. Play the first question correctly to start, then repeat it or play the next one. |
| **专注训练**<br>30 分钟计分练习，未通过的题触底时冻结。 | **Focused practice**<br>A 30-minute scored session that freezes if the player has yet to play the correct notes when A reaches L2. |
| **自由训练**<br>用自己选择的题项进行专注训练。 | **Free practice**<br>Focused practice using a selection of items you choose. |
| **闯关**<br>按关卡规定的速度连续演奏 10 分钟，完整场次可以更新最佳星级。 | **Challenge mode**<br>Play continuously for 10 minutes at the level’s fixed tempo. A full run can update the best star rating. |
| **重练**<br>从训练统计页用原题库或薄弱位置开始新一场训练。 | **Retry**<br>Start another session from the results, using the original pool or only weak positions. |

### 状态与事件 / States and events

| 中文名称与定义 | English term and definition |
| --- | --- |
| **首题等待**<br>手型学习的首题停在 L1，等待完整弹对。 | **Initial wait**<br>The first study label stays at L1 until all required notes are played correctly. |
| **预备拍**<br>正式演奏前用于提示速度和起拍时刻的节拍。 | **Count-in**<br>Beats that establish the tempo and cue the start of playing. |
| **触线**<br>标签下边缘到达 L1 或 L2。 | **Line contact**<br>The bottom edge of a label reaches L1 or L2. |
| **交接时刻**<br>A 触及 L2，若有 B，B 同时触及 L1。是否立即换题取决于模式和判定结果。 | **Handoff point**<br>A reaches L2 as B, if present, reaches L1. The mode and result determine whether the question changes immediately. |
| **冻结**<br>标签序列和节拍器停止，仍接受有效演奏输入。 | **Freeze**<br>Labels and the metronome stop while the app continues to accept valid playing input. |
| **暂停**<br>进度停止，暂停期间的按键不计入答题。 | **Pause**<br>Progress stops. Notes played during the pause do not count toward an answer. |
| **查看答案**<br>K 升起并标出目标琴键，允许试弹，试弹不换题、不计分。 | **Answer preview**<br>K rises to show the target keys. You can try notes without advancing or scoring. |
| **换题**<br>判定对象从 A 切换到 B，后续标签依次前移。 | **Question change**<br>B becomes the current question and later labels move up in sequence. |
| **补弹**<br>专注训练冻结后，在 L2 弹对 A。 | **Correction**<br>Play A correctly at L2 after focused practice freezes. |
| **重演**<br>专注训练关闭答案后，从 L1 再弹一次已结算的 A，保留原分。 | **Replay**<br>After closing a practice preview, play A again from L1. Its original score stands. |

### 音域与题库 / Pitch ranges and question bank

| 中文名称与定义 | English term and definition |
| --- | --- |
| **键盘音域**<br>K 覆盖的实际琴键范围，F2–E6（MIDI 41–88）。 | **Keyboard range**<br>The pitches shown on K, F2–E6 (MIDI 41–88). |
| **根音音域**<br>单音目标及和弦根音的允许范围，B2–B5（MIDI 47–83）。 | **Root range**<br>Allowed single-note targets and chord roots, B2–B5 (MIDI 47–83). |
| **最低可用根音八度**<br>B2 至 A♯3 的 12 个连续琴键。属九、小九、大九的每个根音取此范围内唯一的对应琴键。 | **Lowest available root octave**<br>The 12 pitches from B2 through A♯3. Dominant, minor and major ninth chords use the one matching root key in this range. |
| **根音**<br>决定和弦名称的基准音。转位时仍以根音定位标签。 | **Root**<br>The note that gives a chord its letter name. It anchors the label in every inversion. |
| **低音**<br>实际演奏的和弦中音高最低的音。 | **Bass note**<br>The lowest sounding note in the voicing. |
| **组成音**<br>构成目标和弦的各音，包括根音。 | **Chord tones**<br>The notes that make up the target chord, including its root. |
| **转位**<br>用最低音在和弦中的身份区分排列位置。根音作最低音时为原位。 | **Inversion**<br>The chord tone in the bass determines the inversion. A chord with its root in the bass is in root position. |
| **标签**<br>显示单音或和弦名称及适用转位提示的框体。 | **Label**<br>A visual prompt showing a note or chord name and an inversion cue where applicable. |
| **标签序列**<br>按出题次序排列、一起移动或冻结的一组标签。 | **Label sequence**<br>Labels in question order that move or freeze together. |
| **标签定位点**<br>单音目标或和弦根音的琴键中心。普通标签居中对齐，跨八度九和弦的左侧标线对齐此点。 | **Label anchor**<br>The center of the target note or root key. Standard labels center on it. Ninth chords with flexible octaves align their left marker to it. |
| **手型**<br>按根音音级、和弦性质和转位区分。同音异名和不同八度可共用同一手型。 | **Hand shape**<br>A combination of root pitch class, chord quality and inversion. Enharmonic spellings and different octaves can share a shape. |
| **题项**<br>区分音名拼写、和弦性质和适用转位，同一题项可有多个八度。 | **Question item**<br>A distinct spelling, chord quality and inversion where applicable. One item can occur in several octaves. |
| **演奏位置**<br>题项及其指定的单音或根音八度。统计和薄弱项重练按位置区分。 | **Playing position**<br>An item with a specified note or root octave. Results and weak-position retries distinguish these positions. |
| **题次**<br>一个演奏位置在一场练习中出现一次。补弹和重演仍属于原题次。 | **Question instance**<br>One occurrence of a playing position in a session. Corrections and replays belong to the same instance. |
| **下界独立弹对率**<br>有效题次中，首次到达 L2 时已独立弹对的比例。补弹和重演不改变此比例。 | **Unassisted accuracy at L2**<br>The share of valid questions played correctly without help at the first L2 contact. Corrections and replays leave it unchanged. |

## 验证

```sh
npm test
npm run test:scoring
npm run test:simulation
```

常规测试检查各模式共用的 F2–E6 键盘、B2–B5 根音范围、九和弦根音、L1 点击归属、冻结与查看答案时的标签显隐。还覆盖三条路线与完成标记、10 个训练节点和 6 个 Level 的手型学习、相邻题键位冲突与换题、七和弦转位混练在 60 BPM 下的题库覆盖、共有音与外音判定、预备拍与计分、归零收尾与末拍、统计吸附与限八度重练，以及 MIDI、自由选题、存储迁移和 PWA。评分模拟检查 63,024 个评分组合及 120,006 个交界输入。出题模拟用三种随机种子覆盖 37 个节点的专注训练及 6 个闯关题库，生成 258 万题，检查范围、均衡覆盖与强化冷却。

报告见 [评分模拟](reports/scoring-simulation.json) 和 [出题模拟](reports/scheduler-simulation.json)。浏览器流程使用模拟 MIDI，实体设备与移动端系统权限仍需实机验证。历史截图保留在 reports 目录。
