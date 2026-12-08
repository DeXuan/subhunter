# 贡献指南

感谢你愿意改进本项目。提交前请确认：

1. Fork 并创建功能分支：`git checkout -b feat/your-feature`。
2. 安装依赖：`npm ci`。
3. 本地开发：`npm run dev`。
4. 提交前必须通过：
   - `npm run lint`
   - `npm test`
   - `npm run build`
   - `npm run test:e2e`（首次需 `npx playwright install chromium`）
5. PR 描述中说明改动目的、影响范围与测试结果；涉及政策参数的改动必须附来源（政策文号或公开链接）。

代码风格：TypeScript strict、函数组件 + CSS Modules、纯函数优先、UI 文案使用中文。
