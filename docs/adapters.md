# 适配器开发说明

SubWatch 当前内置 `generic-usage-headers`，它仅对用户提供的 HTTPS URL 发起无 Cookie GET，并从响应头解析统计信息。它不会处理面板登录或读取响应正文。

## 接口

```ts
export type SubscriptionAdapter = {
  id: string;
  label: string;
  supports: (url: URL) => boolean;
  query: (url: URL, signal?: AbortSignal) => Promise<UsageSnapshot>;
};
```

将适配器实现放到 `src/adapters/`，并在应用启动前通过 `registerAdapter(adapter)` 注册。适配器会随本地构建打包，**不要从远程 URL 下载或执行插件代码**。更具体的服务商适配器应优先匹配其明确支持的主机名/路径，然后调用该服务商已公开、授权的只读接口。不得对未知站点尝试登录端点。

## 返回数据

`UsageSnapshot` 需返回 `uploadedBytes`、`downloadedBytes`、`totalBytes`、`expiresAt`（毫秒时间戳）和 `checkedAt`。未知值用 `null`。异常信息不要包含订阅 URL、查询参数、Cookie、密码或完整服务器响应。

## 账号密码适配器的安全要求

当前模型不收集或保存账号密码。若未来新增登录适配器，需要先有服务商官方/公开 API 文档，并确认用户对该账户和接口具有授权。不要根据浏览器页面猜测私有 API，不要绕过验证码、Cloudflare、MFA、速率限制或服务商政策。密码不得发往 SubWatch 服务器或第三方；仅在该适配器明确需要时才应使用独立的本地加密凭据字段，并在 UI 明示保存范围、用途和删除方式。应优先使用只读 token 或订阅响应头，而不是保存登录密码。

登录接口也可能不支持跨域浏览器调用；不要用未审计的公共代理或自行部署代理来规避 CORS。若必须使用可信本地代理，应另行设计并审计威胁模型，不能默默加入当前 MVP。
