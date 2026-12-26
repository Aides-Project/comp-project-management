# Connection and withdrawal

Enable only the actions and resources needed in the selected Area. Enter each resource on its own line. Keep display access separate from authorizing a change. Never enter a credential in a page, Skill, resource field, issue, screenshot or development fixture.

## Asana

Use the host's reviewed [Asana OAuth](https://developers.asana.com/docs/oauth) flow. Check the signed-in user and workspace. The resource is `asana.WORKSPACE_ID.PROJECT_ID`, with positive numeric IDs. For a combined list, authorize every project separately in the same workspace and enter up to two additional project IDs separated by a comma. Clear section filters first. To change a shared task, use the project on its row.

Reading requires `users:read`, `workspaces:read`, `projects:read` and `tasks:read`. Task changes add `tasks:write`. Reading comments adds `stories:read`, posting adds both `stories:read` and `stories:write`. Only project members can be assigned. To remove the assignee, use `none` in both member fields. A deadline can be a day, a timestamp with seconds and time zone, or `clear`.

Disconnect the Asana binding and revoke the app in Asana. Confirm withdrawal before reconnecting. No personal-token or MCP fallback is enabled. Review [workspace distribution](https://developers.asana.com/docs/share-your-app), [directory eligibility](https://developers.asana.com/docs/publish-your-app) and the [API terms](https://asana.com/terms/api-terms) separately. Keep all API content in the native display.

## Trello

Use an approved [Trello Power-Up authorization](https://developer.atlassian.com/cloud/trello/guides/rest-api/authorization/) for the intended member. Start with a private test board. In the host account controls enter the 24-character lowercase hexadecimal member ID from the authorized member record, and supply the Power-Up key and token in the protected field using the form `APIKEY:TOKEN`. Use `read` alone for viewing and add `write` only for changes. No account permission is requested. A token may cover more boards than the binding.

Bind `trello.WORKSPACE_ID.BOARD_ID`. Use the board's `idOrganization` and `id`, each 24 lowercase hexadecimal characters. A short card or board URL will not work. For example, `trello.000000000000000000000001.000000000000000000000002` is a synthetic board. The member must still have active board access.

Choose the destination list and check the two adjacent cards before approving a move. Refresh if a neighbor changes or the list closes. To replace assignees use the complete comma-separated IDs and matching names in order. Use `none` in both fields to clear everyone. A deadline requires a timestamp with seconds and time zone or `clear`. Check the board's audience before commenting or moving. On an uncertain archive, check the board's archived items as well.

Revoke the member's application authorization in Trello account settings and disconnect the workspace connection. A public [Power-Up submission](https://developer.atlassian.com/cloud/trello/guides/power-ups/submitting-your-power-up/) is a separate review.

## Jira Cloud

Connect with [Jira OAuth 3LO](https://developer.atlassian.com/cloud/jira/platform/oauth-2-3lo-apps/). Verify the account, Jira product and site. The resource is `jira.CLOUD_ID.PROJECT_ID`. Find the lowercase cloud UUID in `cloudId` at your site's `/_edge/tenant_info` and the positive numeric project ID in project settings. Example with invented IDs: `jira.12345678-9abc-4def-8877-123456789012.10`.

Sign-in requires `read:me` and `offline_access`. Add `read:jira-work` for reading. Changes require `write:jira-work` as well. Finding an assignee or reassigning also requires `read:jira-user`. The host checks the specific site, project, issue and current workflow. Choose a type or transition before filling fields. Text, calendar dates, single choices and multiple choices are supported. Only use the allowed IDs from the current form. The deadline accepts `YYYY-MM-DD` or `clear`. Refresh after a conflict.

Revoke the Jira app from the Atlassian account's connected apps and remove the local connection. Check Confluence separately. External sharing, unverified-app warnings and Marketplace listing need separate checks. Review [Atlassian developer terms](https://developer.atlassian.com/platform/marketplace/atlassian-developer-terms/) for the intended use.

## Host review and verification

For each of Asana and Jira, require a distinct reviewed application, organization and test environment. Keep any upstream secret in the trusted relay. The upstream HTTPS callback path is `/oauth/v1/{environment}/{id}/{review}/callback` on the approved relay. The desktop uses a separate PKCE loopback callback with an ephemeral port and `/oauth/{id}`. Use only the host's compiled review and its approved scopes. A missing or expired review must block sign-in.

No live credentials, production registration or public listing is supplied. When authorized, verify one private test resource per connection with synthetic records. Test read-only access before enabling a single write. Confirm the change by ID at the provider. Repeat with the original grant withdrawn, a different account and an expired preview. When one source is throttled and another disconnected, verify the third can read and that unrelated sources receive no writes. Retest on the paired client. Never use business data to prove registration.

## 连接与撤销

每个来源分别授权，按领域和资源收窄。每行输入一个资源。只在宿主账户设置中提交必要的凭据。不要把凭据粘贴到页面、技能、资源、问题、截图或测试样本中。

- **Asana**　通过受审 OAuth 登录，核对用户和工作区。资源为 `asana.工作区数字ID.项目数字ID`。跨项目查看时先单独授权同工作区每个项目，清空分区筛选，再输入最多两个附加项目 ID，用英文逗号隔开。改动共享任务时使用所选行指明的项目。读取需用户、工作区、项目和任务读取权限，改动另需任务写入。查看评论需动态读取，发表还需动态写入。仅可改派给项目成员，成员两栏均填 `none` 可取消指派。期限可填日期、带秒和时区的时间戳或 `clear`。停用绑定后到 Asana 撤销应用。工作区分发和目录申请分开核验，禁止使用个人令牌或 MCP 绕过限制。
- **Trello**　从获准 Power-Up 授权开始，先用私人测试看板。在账户设置输入 24 位小写十六进制成员 ID，在受保护的字段按 `APIKEY:TOKEN` 格式输入密钥与令牌。查看只需 `read`，变更新增 `write`，无需账户管理权限。资源格式为 `trello.工作区ID.看板ID`，依次使用看板数据中的 `idOrganization` 和 `id`，均为 24 位小写十六进制。移动前核对目标列表和两张邻卡。改派需按序输入完整成员 ID 和对应姓名，用英文逗号分隔，两栏均填 `none` 会清空全部成员。期限可填带秒和时区的时间戳或 `clear`。归档后结果不明要检查归档区。到 Trello 账户设置撤销应用授权并断开本地连接。公开 Power-Up 需另审。
- **Jira Cloud**　独立通过 3LO 登录，核对账户、产品和站点。按 `jira.云站点UUID.数字项目ID` 绑定，站点的 `/_edge/tenant_info` 返回小写 cloudId，项目设置提供数字 ID。登录需身份和离线权限，查看需工作读取，变更另需工作写入，查询成员或改派还需用户读取。先选类型或转换，再填写当前表单。支持文本、纯日期、单选和多选。期限可填 `YYYY-MM-DD` 或 `clear`。冲突后重新获取表单。到 Atlassian 账户的已连接应用中单独撤销 Jira，再断开本地连接。另行核对 Confluence 权限、外部共享、未核准提示和 Marketplace 准入。

各来源的准确权限、授权和审核资料见上文。Asana 和 Jira 使用各自的受审注册和受信中继。服务端机密不得写入客户端，审核缺失或到期时登录保持关闭。获得独立测试授权后，在私有测试空间使用合成记录。逐个验证读取、审批、写入和按 ID 回读，再检查撤权、异账户、过期预览及配对端。当一家限流、另一家断开时，第三家应可读取，无关来源不得收到写入。
