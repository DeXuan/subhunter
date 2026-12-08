# 安全说明

本项目是纯前端本地应用：没有后端、没有账号体系，用户输入只保存在浏览器本地（localStorage / IndexedDB），构建产物通过 CSP `connect-src 'none'` 禁止一切外部网络请求。

如果你发现安全问题（例如 XSS、依赖漏洞、隐私泄露），请不要公开提交 Issue，优先通过 GitHub 的「Security → Report a vulnerability」私下报告。我们会在确认后尽快修复并在版本说明中致谢。

请勿在 Issue/PR 中粘贴真实账单、身份证号、银行卡号等个人敏感数据。
