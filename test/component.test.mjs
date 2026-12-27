import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import manifest from '../component/component.json' with { type: 'json' }
import fixtures from './fixtures/contracts.json' with { type: 'json' }

const read = file => JSON.parse(readFileSync(new URL('../component/' + file, import.meta.url)))
const sources = {
  asana: {
    origin: 'https://app.asana.com', slot: 'project',
    read: ['tasks', 'sections', 'detail', 'subtasks', 'comments'],
    update: ['move', 'assign', 'due', 'complete', 'reopen'],
    dates: ['day', 'time', 'none', 'hidden']
  },
  trello: {
    origin: 'https://api.trello.com', slot: 'board',
    read: ['cards', 'sections', 'members', 'detail', 'comments', 'placement'],
    update: ['move', 'assign', 'due', 'complete', 'reopen', 'archive'],
    dates: ['time', 'none', 'hidden']
  },
  jira: {
    origin: 'https://api.atlassian.com', slot: 'project',
    read: ['issues', 'detail', 'comments', 'members', 'types', 'fields', 'transitions', 'form'],
    update: ['assign', 'due', 'transition'],
    dates: ['day', 'none', 'hidden']
  }
}

test('one installation with three independent connectors', () => {
  assert.equal(manifest.id, 'project-management')
  assert.equal(manifest.minAidesVersion, '0.8.6')
  assert.deepEqual(manifest.connectors.map(c => c.id), Object.keys(sources))
  assert.deepEqual(new Set(fixtures.map(f => f.connector)), new Set(Object.keys(sources)))
})

for (const {id, entry} of manifest.connectors) {
  const source = sources[id]
  const connector = read(entry)
  const operations = Object.fromEntries(connector.operations.map(op => [op.id, op]))
  const list = operations[source.read[0]]
  test(id + ' cannot substitute another origin, resource or caller', () => {
    assert.equal(entry, 'connectors/' + id + '.json')
    assert.deepEqual(Object.keys(connector).sort(), ['connections', 'operations', 'resources'])
    assert.deepEqual(connector.connections, [{id, origin: source.origin}])
    assert.deepEqual(connector.resources, [{id: source.slot, type: 'resource'}])
    assert.deepEqual(connector.operations.map(op => op.id).sort(),
      [...source.read, 'create', 'comment', ...source.update].sort())
    for (const op of connector.operations) {
      const action = source.read.includes(op.id) ? 'read' : source.update.includes(op.id) ? 'update' : 'create'
      assert.equal(op.connection, id)
      assert.deepEqual(op.resources, [source.slot])
      assert.deepEqual(op.execution, {adapter: 'host', version: 1, capability: 'service', action, profile: {id}})
      assert.deepEqual(op.effects, [action, 'outbound'])
      assert.deepEqual(op.availability, op === list ? ['view', 'widget'] : ['view'])
      assert.ok(op.aliases.some(alias => /\p{Script=Han}/u.test(alias)))
      assert.ok(op.input.required.includes('resource'))
      assert.equal(op.input.properties.resource.format, 'resource')
      assert.equal(op.input.additionalProperties, false)
      assert.equal(op.output.additionalProperties, false)
      assert.deepEqual(op.output.required.toSorted(), ['items', 'resource', 'status'])
      assert.equal(op.output.properties.items.items.additionalProperties, false)
      assert.deepEqual(op.output.properties.items.items.required, ['id', 'title'])
    }
  })
  test(id + ' keeps missing dates, unavailable data and partial pages distinct', () => {
    assert.deepEqual(list.input.properties.period.enum.toSorted(), ['all', 'mine', 'upcoming'])
    assert.deepEqual(list.output.properties.status.enum.toSorted(), ['empty', 'offline', 'ok', 'partial', 'rateLimited'])
    const row = list.output.properties.items.items
    assert.deepEqual(row.properties.dueKind.enum.toSorted(), source.dates.toSorted())
    for (const field of ['member', 'zone', 'through', 'page']) assert.equal(list.input.properties[field].type, 'string')
  })
  test(id + ' changes bind to the selected object and its latest preview', () => {
    for (const operation of [...source.update, 'comment']) {
      for (const key of ['id', 'version', 'previous']) assert.ok(operations[operation].input.required.includes(key))
    }
    const version = id === 'jira' ? 'formVersion' : 'projectVersion'
    assert.ok(operations.create.input.required.includes(version))
    if (id === 'trello') {
      for (const key of ['section', 'sectionName', 'before', 'beforeName', 'after', 'afterName', 'positionVersion']) {
        assert.ok(operations.move.input.required.includes(key))
        assert.ok(operations.placement.output.properties.items.items.properties[key])
      }
    } else if (id === 'jira') {
      for (const key of ['transition', 'transitionName', 'from', 'to', 'formVersion']) {
        assert.ok(operations.transition.input.required.includes(key))
      }
    } else {
      assert.deepEqual(connector.operations.filter(op => op.input.properties.also).map(op => op.id), ['tasks'])
      assert.ok(list.output.properties.items.items.properties.projectResource)
    }
  })
  test(id + ' has a response and permission matrix for each operation', () => {
    for (const op of connector.operations) {
      const cases = fixtures.filter(f => f.connector === id && f.operation === op.id)
      for (const caller of ['agent', 'automation', 'view', 'widget']) {
        const expect = op.availability.includes(caller) ? 'accept' : 'deny'
        assert.ok(cases.some(f => f.caller === caller && f.expect === expect && !f.output), op.id + ' ' + caller)
      }
      assert.ok(cases.some(f => f.expect === 'deny' && f.output))
      assert.ok(cases.some(f => f.expect === 'accept' && f.output?.status === 'ok'))
      for (const {input, output, expect} of cases) {
        if (expect === 'accept') {
          assert.ok(input.resource.startsWith(id + '.'))
          if (output) assert.equal(output.resource, input.resource)
        }
      }
    }
  })
}

test('the same three source bindings work independently across pages, widgets and both locales', () => {
  const en = read('locales/en.json')
  const zh = read('locales/zh-Hans.json')
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
  assert.equal(en['component.description'], manifest.description)
  for (const group of ['views', 'widgets']) {
    assert.deepEqual(manifest[group].map(row => row.id).sort(), Object.keys(sources).sort())
    for (const {id, name, entry, requires} of manifest[group]) {
      const page = read(entry)
      const key = group.slice(0, -1) + '.' + id + '.name'
      assert.equal(page.title, '@l10n:' + key)
      assert.equal(name, en[key])
      assert.match(zh[key], /\p{Script=Han}/u)
      assert.deepEqual(requires, ['connector:' + id])
      for (const locale of [en, zh]) assert.ok(locale['connector.' + id + '.resourceHint'].includes(id + '.'))
      if (group === 'views') continue
      const view = read(manifest.views.find(row => row.id === page.target).entry)
      const [list] = page.dataSources
      assert.equal(page.target, id)
      assert.equal(list.input.period, view.state.period)
      assert.equal(list.input.resource, '$state.resource')
      assert.equal(list.input.zone, '$state.zone')
      assert.ok(view.actions.some(action => action.operation === list.operation))
      const cases = fixtures.filter(f => f.connector === id && f.operation === list.operation && f.caller === 'widget')
      const states = cases.filter(f => f.expect === 'accept' && f.output).map(f => f.output.status)
      assert.deepEqual(new Set(states), new Set(['ok', 'partial', 'empty', 'offline', 'rateLimited']))
      assert.ok(cases.some(f => f.expect === 'deny' && !f.input.resource))
    }
  }
})

for (const [language, board, unavailable] of [
  ['en', /private (Trello )?board/i, /unavailable/i],
  ['zh-Hans', /私人看板/, /暂不可用|暂时无法登录/]
]) {
  test(language + ' limits discovery to private Trello boards and identifies unavailable sources', () => {
    const messages = read('locales/' + language + '.json')
    const copy = ref => messages[ref.slice('@l10n:'.length)]
    const [skill] = manifest.skills
    const description = messages['component.description']
    assert.match(description, board)
    assert.match(description, /Power-Up/)
    assert.match(description, /member token|成员令牌/)
    assert.doesNotMatch([description, ...manifest.keywords, ...skill.aliases, ...skill.examples].join(' '), /Asana|Jira/i)
    assert.match(skill.examples[language === 'en' ? 0 : 1], board)
    for (const {id, name} of manifest.connectors) {
      const supported = id === 'trello'
      const expected = supported ? board : unavailable
      const key = 'connector.' + id
      if (language === 'en') assert.equal(name, messages[key + '.name'])
      if (!supported) assert.match(messages[key + '.name'], unavailable)
      assert.match(messages[key + '.resourceHint'], expected)
      for (const group of [manifest.views, manifest.widgets]) {
        const page = read(group.find(row => row.id === id).entry)
        if (!supported) assert.match(copy(page.title), unavailable)
        for (const ref of [page.emptyState, page.errorState]) {
          assert.match(copy(ref), expected)
          if (!supported) assert.match(copy(ref), /OAuth/)
        }
        if (page.configuration) {
          assert.match(copy(page.configuration.properties.resource.description), expected)
        } else {
          assert.ok(page.layout.some(node => node.text === '@l10n:' + key + '.resourceHint'))
        }
      }
    }
  })
}
