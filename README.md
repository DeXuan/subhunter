# 订阅猎人 SubHunter

> 导入账单 CSV，30 秒找出所有自动续费。数据永不离开你的浏览器。

**8 种账单格式 · 四维置信度识别 · 校准工作台 · 分类预算 · 本地优先**

[![CI](https://github.com/DeXuan/subhunter/actions/workflows/ci.yml/badge.svg)](https://github.com/DeXuan/subhunter/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

## 为什么做这个

「卸载了 App 还在扣钱」「订阅越开越多，一年到底花了多少说不清」——这类问题反复出现在账单里。
订阅猎人把账单 CSV 变成一份可管理的订阅台账：自动识别周期性扣款、算出年化成本、提醒下次扣费，并允许你用自己的真实账单校准识别准确率。

## 功能

- **账单导入**：支持支付宝、微信、招商银行信用卡、工商银行储蓄卡、建设银行信用卡及通用银行信用卡/储蓄卡共 8 种格式；自动识别 UTF-8 / GBK 编码。
- **订阅识别**：同商户 ≥2 次扣款 + 间隔规律 40% + 金额稳定 30% + 次数 20% + 关键词 10%，输出四维置信度。
- **订阅编辑**：名称、金额、周期、下次扣款日、状态、分类、支付方式、备注均可人工修正——识别错了也能改回来。
- **总览 Dashboard**：月度/年度支出、活跃订阅数、未来 7 天待扣、分类占比、Top 5 最贵订阅、未来 30 天扣款时间线。
- **分类预算**：为每个分类设置月度预算，总览页实时显示进度与超支提醒。
- **校准工作台**：导入真实账单 → 人工标注 → 回测（Precision / Recall / F1 / 混淆矩阵）→ 调整阈值，验证你自己账单上的识别准确率。
- **台账与日历**：编辑、标记取消、删除、排序筛选；续费日历按月查看即将扣款。
- **数据导出**：JSON 全量备份/恢复 + CSV 台账导出（含分类、支付方式、年化成本）。

## 隐私承诺

- 无账号、无第三方分析 SDK；本站数据服务（PostgreSQL）保存订阅、账单与标注数据，以匿名签名 Cookie 区分用户。
- 账单文件在浏览器 Web Worker 中解析，仅把解析结果提交本站同源 API，不向任何第三方发送。
- CSP `connect-src 'self'` 仅允许同源请求；IndexedDB 保留本地缓存以支持离线使用。
- 支持 JSON/CSV 导出与「清空本地 + 云端数据」。

## 截图

| 首页 | 总览 Dashboard |
|---|---|
| ![首页](docs/screenshots/home.png) | ![Dashboard](docs/screenshots/dashboard.png) |

| 订阅台账 | 校准工作台 |
|---|---|
| ![台账](docs/screenshots/ledger.png) | ![校准](docs/screenshots/calibration.png) |

## 快速开始

```bash
npm ci
npm run dev          # http://127.0.0.1:5180/web/subhunter/
npm test             # Vitest 单元测试
npm run test:e2e     # Playwright E2E
npm run build        # tsc + vite build
npm run lint
```

## 架构

```
src/
├── components/          # 布局 / 订阅卡片表格 / 上传区 / 编辑弹窗 / 校准组件
├── pages/               # 首页 / 导入 / 台账 / 总览 / 校准 / 日历 / 设置 / 关于
├── hooks/               # useSubscriptions / useFileImport / useAnnotations / useBudgets
├── lib/
│   ├── csv/             # 编码探测 + CSV 解析 + 8 种账单适配器 + Worker
│   ├── analysis/        # 周期检测 / 金额稳定度 / 关键词 / 年化
│   ├── calibration/     # 标注模型 + 回测引擎
│   ├── stats.ts         # Dashboard 统计纯函数
│   ├── categories.ts    # 分类与支付方式常量
│   ├── api.ts           # 同源数据服务客户端（/toolapi）
│   └── storage/         # IndexedDB 缓存 / JSON / CSV 导入导出
└── types/
```

设计原则：

- **解析与展示分离**：CSV 适配器只产出统一 `Transaction`，分析层与 UI 不关心文件来自哪家银行。
- **本地优先**：存储只用 IndexedDB/localStorage，随时可导出迁移。
- **可验证**：算法不是黑箱，校准工作台让用户自己度量准确率。

## 数据服务（PostgreSQL）

订阅、账单明细、标注与预算通过同源 `/toolapi` 写入 PostgreSQL（服务端代码：[tool-data-service](https://github.com/DeXuan/tool-data-service)）：

- 匿名签名 Cookie（`tool_uid`）区分用户，无账号体系；
- 主要表：`sub_subscriptions`、`sub_bills`、`sub_transactions`、`sub_annotations`、`sub_budgets`；
- IndexedDB/localStorage 仅作为离线缓存，API 不可用时自动降级；
- CSP 为 `connect-src 'self'`，仅允许同源请求。

## 测试与质量

- **266 个 Vitest 单元测试 + 9 个 Playwright E2E**，覆盖解析、分析、存储、校准、统计、导出与导入→识别→编辑→Dashboard→预算全链路。
- CI（GitHub Actions）执行 lint / test / build / e2e。
- Lighthouse（desktop）：Performance / Accessibility / Best Practices 均为 100。

## 设计参考

- [Wallos](https://github.com/ellite/Wallos)：订阅总览仪表盘、分类统计、预算与到期提醒的产品结构。
- [Firefly III](https://github.com/firefly-iii/firefly-iii)：周期交易、分类/标签与 CSV 导出的数据组织方式。
- [Actual Budget](https://github.com/actualbudget/actual)：local-first 数据优先与预算视角。

## License

MIT
