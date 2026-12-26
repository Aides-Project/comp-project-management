# Project Management

[简体中文](README.zh-Hans.md)

## Overview

Track work in Asana, Trello or Jira Cloud from one Aides component. Connect just the sources you use. A task, card and issue with the same title stay separate. Nothing is copied to Tasks or to another service.

This is a local candidate. Live accounts and public distribution have not been verified. Asana and Jira sign-in stay unavailable until the host has the corresponding reviewed OAuth configuration.

## Features

- Choose a source and project or board. Check everything, work assigned to you or upcoming deadlines. Narrow results by member and cutoff date. Upcoming includes overdue work and the next seven days. Each read-only widget covers one source.
- **Asana** shows progress, sections, immediate subtasks and comments. Select up to three authorized projects in one workspace to count a shared task once. Select a single project to create a task or filter by section. After typing a new task title, reload that project’s tasks before submitting. Moving a task changes its section in that project only. Completing, reopening, reassigning and changing the deadline affect every project that shares the task.
- **Trello** shows lists, labels, members and checklist items. After editing a new card, refresh the destination lists before submitting. To move an existing card, drag it or use the keyboard and preview both neighbors. A move, completing its due date and archiving are separate changes. Assigning members replaces the entire current set.
- **Jira Cloud** presents issue types, current workflow transitions, required fields and choices for the selected site and project. Use Jira for unsupported required fields, subtasks and restricted comments. Comments posted here have no additional role restriction.

## Getting started

1. In a compatible test workspace, install the verified archive in Component Center. Enable Project Management in the intended Area. Choose one source, account and the read actions you need. Leave other sources and writes off until needed.
2. Follow the [connection guide](ACCESS.md). Bind one resource per line. For example, replace both numbers in `asana.12001.12002` with your workspace and project IDs. Choose that same resource on the source page.
3. Choose **Assigned to me**, **Due soon** or **Project board**. Under **Filters and page**, choose a time zone such as `Asia/Shanghai` and load the list. UTC is the default. Check the source, freshness and coverage before opening an item. Review dates without times as calendar dates. An unavailable date is different from a date that has not been set.
4. To make a change, select the correct account, resource and item by ID. For a new item, specify its destination. Review the original and proposed values, visibility and possible notifications. Approve only in the owning Area. Confirm the returned ID and check the original item.

### Deadline widgets

Add **Asana deadlines**, **Trello deadlines** or **Jira deadlines** with the connection used by its page. Enter one authorized resource and the time zone for the cutoff. Asana keeps original dates and timestamps, Trello shows UTC times and Jira shows calendar dates.

Check **Last checked · device time** before acting. This uses the device clock’s time zone. The cutoff still uses the zone you chose. A dash indicates a missing value. Expand a row for the ID and last change. To open the full list, select the heading, check the resource and time zone, then load the list. The heading needs exactly one matching page enabled on the same connection.

## Examples

Ask **Review deadlines and card moves** “List my work due by Friday and move only the Trello card I select.” It guides you through the native controls without receiving your project data. Keep results and credentials out of Chat. In each enabled source, select **Assigned to me**. **Due through** includes the whole day. Enter Friday to include it or Thursday for work due strictly before Friday. Check the time zone and inspect additional pages. Compare IDs and open the intended card in Trello. Choose its target list and preceding card or the top position. Confirm both neighbors before approving. Verify the resulting card order. No other source needs write permission.

For a shared Asana task, check the project on the selected row before moving sections. For a Jira issue, check the site even when the issue key looks familiar. Fetch available transitions again if another person changes the issue.

## Requirements

Use Aides 0.8.3 or later with service v1, ecosystemServices v2 and serviceGroups v1 on both host and client. A compatible build, active connection, network access and the provider's permissions are all required. Your organization's plan, fees, admin policy and distribution limits still apply. This component does not purchase or provision accounts.

Asana requires reviewed OAuth, Trello requires an authorized Power-Up key and member token, and Jira Cloud requires its own reviewed OAuth 3LO registration. Signing in to Confluence grants no Jira access. Contact the workspace administrator if review is missing. See [account setup and review](ACCESS.md).

## Permissions

Only the selected provider receives the identifiers, query parameters and changes needed for the operation. Data is for native display. The Skill has no service calls. The component grants no model access, content storage, search indexing, vectorization, background automation or cross-service forwarding. Credentials belong in the host account controls only.

A partial list cannot establish that an item was deleted. On rate limits, wait for the indicated interval. If offline or denied, restore the same connection and refresh that source. Other sources can continue. A concurrent edit can occur even after approval. If the preview is stale, reload and review again. If a write times out, check the source item, comments, archived cards or target project before approving anything else. Never retry an uncertain change automatically.

To withdraw access, disable the source in the Area, remove the binding, revoke the provider grant and disconnect the workspace account. Check any other Areas using that account first. Removing the component leaves provider records intact. Reconnect only after checking the identity, grants and previously disabled operations.

## Development

Use Node.js 24.12 or later. The [public workflow pin](https://github.com/Aides-Project/components/tree/fb38dca1f923a86fb6eb452a2a873de701b58a26) predates service groups. For local testing set AIDES_COMPONENT_CLI to the absolute path of cli/index.mts in a reviewed, group-aware components checkout using its matching SDK. Do not publish until all four workflow references can move to one approved public revision.

~~~sh
node "$AIDES_COMPONENT_CLI" inspect component
node "$AIDES_COMPONENT_CLI" validate component
node "$AIDES_COMPONENT_CLI" locales component
node "$AIDES_COMPONENT_CLI" test component test/fixtures/contracts.json
node --test 'test/*.test.mjs'
node "$AIDES_COMPONENT_CLI" publication check
node "$AIDES_COMPONENT_CLI" publication check --version 1.0.0
node "$AIDES_COMPONENT_CLI" package component dist
node "$AIDES_COMPONENT_CLI" verify dist/*.zip dist/*.sha256
node "$AIDES_COMPONENT_CLI" inspect dist/*.zip
~~~

Check both languages, denied and partial results, cancellation, interrupted delivery and fresh approval after conflicts. Test the final archive in an isolated workspace, including single-source activation and removal. Only component/ belongs in the ZIP.

## Contributing

See the [contribution guide](CONTRIBUTING.md) and [release notes](CHANGELOG.md). Use synthetic records and separate tests for each provider and caller.

## License

[MIT](LICENSE). Each provider's terms apply to its service and data.
