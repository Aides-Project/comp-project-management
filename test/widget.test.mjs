import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import fixtures from './fixtures/contracts.json' with { type: 'json' }

const read = path => JSON.parse(readFileSync(new URL('../component/' + path, import.meta.url)))
const flatten = nodes => nodes.flatMap(node => [node, ...flatten(node.children ?? [])])
const lists = { asana: 'tasks', trello: 'cards', jira: 'issues' }

for (const [id, operation] of Object.entries(lists)) {
  const widget = read('widgets/' + id + '.json')
  const { operations } = read('connector/' + id + '.json')
  const allowed = operations.filter(op => op.availability.includes('widget'))
  const [op] = allowed
  const samples = fixtures.filter(row => row.connector === id && row.caller === 'widget')
  const nodes = flatten(widget.layout)
  const [source] = widget.dataSources

  test(id + ' reads only its upcoming list and opens its own view', () => {
    assert.equal(widget.presentationVersion, 4)
    assert.equal(widget.target, id)
    assert.equal(widget.title, '@l10n:widget.' + id + '.name')
    assert.equal(widget.accessibility, widget.title)
    assert.equal(widget.dataSources.length, 1)
    assert.deepEqual([source.id, source.operation, source.name], [operation, operation, widget.title])
    assert.deepEqual(allowed.map(entry => entry.id), [operation])
    assert.equal(op.connection, id)
    assert.deepEqual(op.effects, ['read', 'outbound'])
    assert.equal(op.execution.profile.id, id)
    for (const other of operations.filter(entry => entry.id !== operation)) {
      assert.ok(samples.some(s => s.operation === other.id && s.expect === 'deny'), other.id)
    }
    for (const key of ['actions', 'refresh', 'chat', 'navigation', 'state']) assert.ok(!(key in widget))
    for (const node of nodes) {
      assert.ok(['text', 'row', 'list', 'binding'].includes(node.type))
      for (const key of ['action', 'target', 'documents', 'reference', 'asset']) assert.ok(!(key in node))
      if (node.source) assert.equal(node.source, operation)
    }
  })

  test(id + ' requires the selected resource and cutoff zone, ignoring foreign state', () => {
    const config = widget.configuration
    assert.deepEqual(config.required, ['resource', 'zone'])
    assert.deepEqual(Object.keys(config.properties), config.required)
    assert.equal(config.additionalProperties, false)
    const { title, description, ...spec } = config.properties.resource
    assert.deepEqual(spec, op.input.properties.resource)
    assert.equal(title, '@l10n:tile.' + id + '.resource')
    assert.equal(description, '@l10n:tile.' + id + '.hint')
    const zone = config.properties.zone
    assert.deepEqual([zone.default, zone.minLength, zone.maxLength], ['UTC', 1, op.input.properties.zone.maxLength])
    assert.ok(nodes.some(n => n.type === 'binding' && n.id === 'resource' && n.title === title))
    assert.deepEqual(nodes.find(n => n.text === '@l10n:tile.window').arguments, { zone: '$state.zone' })
    const { resource } = samples.find(row => row.expect === 'accept' && row.operation === operation).input
    for (const zone of ['UTC', 'Asia/Shanghai', 'America/New_York']) {
      const state = { zone, resource, period: 'all', through: '2099-12-31', page: '8', also: '9999', id: '1' }
      const input = Object.fromEntries(Object.entries(source.input).map(([key, value]) =>
        [key, value.startsWith('$state.') ? state[value.slice(7)] : value]))
      assert.deepEqual(input, { resource, period: 'upcoming', zone })
    }
  })
}
