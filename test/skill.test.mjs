import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import manifest from '../component/component.json' with { type: 'json' }
import cases from './fixtures/contracts.json' with { type: 'json' }

const read = path => readFileSync(new URL('../component/' + path, import.meta.url), 'utf8')
const json = path => JSON.parse(read(path))
const entry = 'skills/project-management/SKILL.md'
const skill = read(entry)
const [en, zh] = skill.split('\n## 简体中文\n')
const lists = { asana: 'tasks', trello: 'cards', jira: 'issues' }

test('the guide is discoverable without any service binding or extra entry point', () => {
  assert.equal(manifest.skills.length, 1)
  const [guide] = manifest.skills
  assert.equal(guide.id, 'project-management')
  assert.equal(guide.entry, entry)
  assert.deepEqual(Object.keys(guide).sort(), ['aliases', 'entry', 'examples', 'id', 'name'])
  assert.equal(guide.name, json('locales/en.json')['skill.project-management.name'])
  assert.match(json('locales/zh-Hans.json')['skill.project-management.name'], /\p{Script=Han}/u)
  assert.match(skill, /^---\nname: project-management\ndescription: [^\n]+\n---\n/)
  assert.deepEqual(guide.examples, [en, zh].map(body => body.match(/^> (.+)$/m)[1]))
})

for (const [language, body, boundary, steps] of [
  ['en', en, /Never call a tool/, ['Thursday', 'Open board to move cards', 'both neighbors', 'Confirm and request move', 'Read cards again', 'Never retry automatically']],
  ['zh-Hans', zh, /禁止调用工具/, ['周四', '打开看板并移动卡片', '前后邻卡', '确认并提交移动申请', '重新读取卡片', '禁止自动重试']]
]) {
  test(language + ' instructions match the native filter labels and review sequence', () => {
    const copy = json('locales/' + language + '.json')
    assert.match(body, boundary)
    const keys = ['page.mine', 'page.filters', 'page.filter.through',
      ...Object.entries(lists).map(([provider, list]) => 'page.' + provider + '.action.' + list)]
    for (const key of keys) assert.ok(body.includes('**' + copy[key] + '**'), key)
    let cursor = -1
    for (const step of steps) {
      cursor = body.indexOf(step, cursor + 1)
      assert.notEqual(cursor, -1, step)
    }
  })
}

for (const [provider, list] of Object.entries(lists)) {
  test(provider + ' exposes the deadline filters in its own View and denies identical Agent requests', () => {
    const view = manifest.views.find(item => item.id === provider)
    assert.deepEqual(view.requires, ['connector:' + provider])
    const page = json(view.entry)
    const listAction = page.actions.find(action => action.operation === list)
    assert.equal(page.state.zone, 'UTC')
    for (const key of ['period', 'zone', 'through', 'page']) assert.equal(listAction.input[key], '$state.' + key)
    const connector = json(manifest.connectors.find(item => item.id === provider).entry)
    assert.ok(connector.operations.find(op => op.id === list).input.properties.period.enum.includes('mine'))
    for (const op of connector.operations) {
      assert.ok(!op.availability.includes('agent'), op.id)
      const inputs = cases.filter(c => c.connector === provider && c.operation === op.id && !c.output)
      const allowed = inputs.find(c => c.caller === 'view' && c.expect === 'accept')
      assert.ok(allowed, op.id)
      assert.ok(inputs.some(c => c.caller === 'agent' && c.expect === 'deny' &&
        isDeepStrictEqual(allowed.input, c.input)), op.id)
    }
  })
}

test('the same Trello preview supplies both neighbors and the selected version for the native move', () => {
  const { operations } = json('connectors/trello.json')
  const preview = operations.find(op => op.id === 'placement')
  const move = operations.find(op => op.id === 'move')
  assert.equal(preview.execution.action, 'read')
  assert.equal(move.execution.action, 'update')
  const projected = preview.output.properties.items.items.properties
  for (const key of ['id', 'version', 'previous', 'section', 'sectionName', 'after', 'afterName',
    'before', 'beforeName', 'positionVersion']) {
    assert.ok(move.input.required.includes(key), key)
    assert.equal(projected[key].type, move.input.properties[key].type, key)
  }
  assert.equal(move.output.properties.verified.type, 'boolean')
  for (const key of ['completed', 'archived', 'due', 'member', 'message']) {
    assert.ok(!Object.hasOwn(move.input.properties, key), key)
  }
})

test('only private Trello boards are offered in both walkthroughs', () => {
  const description = skill.match(/^description: (.+)$/m)[1]
  assert.match(description, /private Trello boards/)
  assert.doesNotMatch(description, /Asana|Jira/)
  assert.match(en, /Asana and Jira are unavailable pending separate OAuth approvals/)
  assert.match(en, /Stop if the board is no longer private/)
  assert.match(zh, /Asana 和 Jira 各自的 OAuth 审核尚未完成，暂不可用/)
  assert.match(zh, /看板不再为私人可见时请停止操作/)
})
