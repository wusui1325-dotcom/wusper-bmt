# WUSPER BMT — 3D 羽毛球錦標賽

線上遊玩：**[https://bmt.wusper.com](https://bmt.wusper.com)**

現代室內體育館風格的 3D 羽毛球網頁遊戲，基於 Three.js、Web Audio API 與 Cloudflare Workers Durable Objects 打造，支援單人 AI 與即時線上 PvP 匹配。

## 特色
- **擴大賽場與現代場館**：更大的錦標賽球場與觀眾看台、楓木外場地坪、場館大螢幕即時比分板與精緻關節運動員模型。
- **八大羽球競技動作**：高遠球（`J`）、吊球（`K`）、平抽擋（`U`）、高挑底線（`I`）、搓網旋轉小球（`O`）、假推變線（`H`）、高點跳殺（`Space`/`L`）與跨步衝刺（`Shift`/`E`）。
- **無輔助純競技判定 + 連按懲罰**：移除落點預測環與操作提示，並加入揮拍節奏穩定度與連按僵直／失誤懲罰機制。
- **即時線上 PvP 匹配**：透過 Cloudflare Workers + Durable Objects（`worker/index.js`）提供 WebSocket 快速隨機匹配與私人房號對戰。
- **行動端人體工學操作**：左半屏任意位置拖動即以起始點生成浮動虛擬搖桿；右下角採用右手拇指雙弧扇形配置八大動作鍵。

## 授權
[MIT License](LICENSE)
