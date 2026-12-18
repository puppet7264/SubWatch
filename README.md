# SubWatch · VPN / 代理订阅用量管理

**本地优先的订阅用量看板。** 批量保存多个 HTTPS 订阅链接，手动查询流量和到期信息；没有后端服务，也不把你的订阅链接发送给 SubWatch 服务器。

> **先看范围：** 当前 MVP 不支持输入服务商面板账号密码并自动登录。它只尝试读取订阅链接响应中公开给客户端的用量信息头。如果服务商只在登录面板中展示用量，或浏览器无法跨域读取，该服务目前不能查询。不会猜测或硬编码商家 API。

## 语言 / Languages / 言語

- [简体中文](README.md)
- [English](README.en.md)
- [日本語](README.ja.md)

## 项目简介

SubWatch 面向需要同时查看多个 VPN / 代理订阅状态的用户：把自己有权访问的订阅 HTTPS 地址集中放进一个本地看板，按需手动刷新，不必逐个打开网页查找流量信息。它是一款轻量的浏览器端工具，不是 VPN 客户端、订阅转换服务或服务商账号管理后台。

### 使用流程

1. 首次打开时设置本地保险库密码，然后添加一条或多条 HTTPS 订阅地址。
2. SubWatch 在当前浏览器中加密保存订阅记录；需要检查时，点击单条或“刷新全部”。
3. 浏览器直接请求相应订阅主机，应用只解析响应头中可读取的流量与到期字段，并把结果显示在看板中。

典型的响应头格式示意（仅为格式示例，不代表所有服务商都提供这些字段）：

```http
subscription-userinfo: upload=123456; download=789012; total=5000000; expire=1893456000
```

### 适用范围

- **适合：** 服务商的 HTTPS 订阅响应头已提供用量信息，且浏览器允许当前页面读取这些响应头的情况。
- **暂不适合：** 只能通过服务商网页登录账号密码查看用量，或要求通过验证码、MFA、反爬校验才能取得数据的情况。当前版本不会自动登录，也不会绕过这些限制。

## 功能

- 单条或批量添加订阅；每行可写 `名称 | https://...`，也可只写 URL。
- 手动刷新单条或全部订阅，显示剩余流量、上传/下载、总量、到期时间、上次检查时间和错误状态。
- 使用 Web Crypto，以 PBKDF2-SHA-256（600,000 次迭代）派生密钥，再用 AES-GCM 加密订阅记录，保存在当前浏览器的 `localStorage`。
- 适配器接口已预留；内置通用适配器只读响应头，不读取订阅正文。

## 安装与运行

需要 Node.js 20.19+（或 22.12+）和 npm。在解压后的项目目录运行：

```bash
npm ci
npm run dev
```

在浏览器打开终端显示的本机地址（通常为 `http://127.0.0.1:5173`），首次创建至少 12 位的保险库密码。保险库密码不是服务商密码，忘记后无法恢复数据。

检查测试和生产构建：

```bash
npm test
npm run build
npm run preview
```

## 支持范围与已知限制

- 目前只支持用户有权访问的 **HTTPS 订阅链接**，不支持面板账号密码登录。
- 读取 `subscription-userinfo` / `subscription-info`，或单独的 `upload`、`download`、`total`、`expire` 响应头（也接受 `x-` 前缀）。不同服务商的字段实现可能不同，不能保证所有订阅都兼容。
- 流量按字节解析；`expire` 可为 Unix 秒、Unix 毫秒或可解析日期，`0` 表示未提供到期时间。
- 查询由浏览器直接发往订阅地址所在主机。跨域时服务商必须允许页面来源，并通过 `Access-Control-Expose-Headers` 暴露这些用量头。出现 CORS 或网络错误时，本项目不会通过服务器代理绕过限制。
- 不自动刷新、不同步设备、不读取响应正文；响应正文可能包含节点或访问凭据。

## 安全与隐私

- 保险库密码只用于本地派生加密密钥，不会保存或上传。应用不收集服务商账号密码，也不把令牌发送给第三方。
- 订阅 URL 通常包含秘密令牌。请求会直接发送到用户填写的 HTTPS 地址，携带该 URL 的路径和查询参数；不携带浏览器 Cookie/HTTP 凭据、不跟随重定向、不设置 Referer。
- AES-GCM 保护浏览器本地静态数据，不防恶意扩展、设备恶意软件或已解锁页面中的同源脚本。请勿在共享设备解锁，也不要把真实订阅 URL 截图、贴进 issue 或提交到 Git。
- 清理浏览器网站数据、卸载浏览器或更换设备可能导致本地记录丢失。请自行安全备份原始订阅地址；忘记保险库密码无法恢复。
- 不绕过验证码、Cloudflare、MFA、反爬措施、CORS 或服务商限制。账号密码适配器必须先以服务商公开且获授权的 API 文档为依据，详见 [`docs/adapters.md`](docs/adapters.md)。

## 上传到 GitHub

### 网页方式

1. 解压 `subwatch-mvp.zip`，进入里面的 `subwatch-mvp` 项目目录。
2. 登录 GitHub，点右上角 **+ → New repository**，选仓库名，并按你的意愿选择 **Public** 或 **Private**。
3. 建议创建空仓库，不要预先勾选生成 README、License 或 `.gitignore`，因为项目里已经包含这些文件。
4. 在新仓库点 **Add file → Upload files**，上传解压后项目目录中的文件和文件夹（不要上传 `node_modules` 或 `dist`）。填写提交说明并点 **Commit changes**。

### Git 命令方式

在解压后的 `subwatch-mvp` 项目目录执行。先在 GitHub 建好空仓库，再把下面地址换成你自己的仓库地址：

```bash
git init
git add .
git commit -m "Initial SubWatch MVP"
git branch -M main
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

`node_modules/`、`dist/` 和构建缓存已在 `.gitignore` 中排除。**不要把真实订阅 URL、保险库数据或任何密码提交到 GitHub**，即使仓库是 Private 也一样。

## 开发测试

```bash
npm test
npm run build
```

适配器接口和安全边界见 [`docs/adapters.md`](docs/adapters.md)。许可协议：[MIT](LICENSE)。
