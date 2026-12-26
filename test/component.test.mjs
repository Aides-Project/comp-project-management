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
  assert.equal(manifest.minAidesVersion, '0.8.3')
  assert.deepEqual(manifest.connectors.map(c => c.id), Object.keys(sources))
  assert.deepEqual(new Set(fixtures.map(f => f.connector)), new Set(Object.keys(sources)))
})

for (const {id, entry} of manifest.connectors) {
  const source = sources[id]
  const connector = read(entry)
  const operations = Object.fromEntries(connector.operations.map(op => [op.id, op]))
  const list = operations[source.read[0]]
  test(id + ' cannot substitute another origin, resource or caller', () => {
    assert.equal(entry, 'connector/' + id + '.json')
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
