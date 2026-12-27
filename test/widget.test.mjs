import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import fixtures from './fixtures/contracts.json' with { type: 'json' }

const read = path => JSON.parse(readFileSync(new URL('../component/' + path, import.meta.url)))
const flatten = nodes => nodes.flatMap(node => [node, ...flatten(node.children ?? [])])
const lists = { asana: 'tasks', trello: 'cards', jira: 'issues' }

for (const [id, operation] of Object.entries(lists)) {
  const widget = read('widgets/' + id + '.json')
  const { operations } = read('connectors/' + id + '.json')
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
      assert.ok(['text', 'row', 'list', 'binding', 'stack'].includes(node.type))
      for (const key of ['action', 'target', 'documents', 'reference', 'asset']) assert.ok(!(key in node))
      if (node.source) assert.equal(node.source, operation)
    }
  })

  test(id + ' previews only localized sample deadlines at all three sizes', () => {
    const {widgetPresentation: preview, ...live} = widget
    assert.equal(widget.size, 'medium')
    assert.equal(preview.version, 1)
    assert.deepEqual(preview.variants, {small: {maxRows: 1}, medium: {maxRows: 3}, large: {maxRows: 6}})
    assert.doesNotMatch(JSON.stringify(live), /\.sample\./)
    const {rows} = preview.sample
    assert.ok(rows.length > preview.variants.medium.maxRows && rows.length <= preview.variants.large.maxRows)
    for (const language of ['en', 'zh-Hans']) {
      const messages = read('locales/' + language + '.json')
      const dates = rows.map(row => {
        assert.deepEqual(Object.keys(row).sort(), id === 'asana' ? ['title', 'value'] : ['detail', 'title', 'value'])
        for (const [field, ref] of Object.entries(row)) {
          assert.ok(ref.startsWith('@l10n:widget.' + id + '.sample.') && ref.endsWith('.' + field))
          const text = messages[ref.slice('@l10n:'.length)]
          assert.ok(typeof text === 'string' && text.trim())
          assert.doesNotMatch(text, /[<>{}$]|:\/\//)
        }
        return messages[row.value.slice('@l10n:'.length)]
      })
      const timed = dates.filter(value => /\d{2}:\d{2} UTC$/.test(value))
      if (id === 'asana') assert.ok(timed.length > 0 && timed.length < dates.length)
      if (id === 'trello') assert.equal(timed.length, dates.length)
      if (id === 'jira') for (const date of dates) assert.doesNotMatch(date, /:|UTC/)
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

  test(id + ' shows deadline precision, row identity and freshness without personal or write fields', () => {
    const rows = nodes.filter(node => node.type === 'list')
    assert.equal(rows.length, 1)
    const [list] = rows
    const extras = id === 'jira' ? ['key', 'state'] : id === 'trello' ? ['sectionName'] : []
    assert.deepEqual(list.fields, ['title', 'due', ...extras, 'updated', 'id'])
    assert.deepEqual(Object.keys(list.columns), list.fields)
    for (const key of list.fields) {
      assert.ok(op.output.properties.items.items.properties[key])
      assert.match(list.columns[key].label, /^@l10n:tile\./)
      assert.equal(Boolean(list.columns[key].detail), !['title', 'due', 'key'].includes(key))
    }
    const due = list.columns.due
    // Asana can mix civil days and instants in one response. Preserve the
    // original ISO date or explicit offset instead of inventing a midnight.
    assert.equal(due.format, { asana: 'text', trello: 'dateTime', jira: 'date' }[id])
    assert.equal(due.timeZone, id === 'trello' ? 'UTC' : undefined)
    assert.equal(list.columns.updated.format, 'dateTime')
    assert.equal(list.columns.updated.timeZone, 'UTC')
    const same = { title: 'Review', updated: '2026-12-26T12:00:00Z', link: 'private', memberName: 'private' }
    const dates = id === 'asana' ? ['2026-12-27', '2026-12-26T16:05:00Z'] :
      id === 'trello' ? ['2026-12-26T16:05:00Z', '2026-12-27T00:05:00+08:00'] : ['2026-12-27', '2026-12-27']
    const records = dates.map((due, i) => ({ ...same, id: String(i + 1), due }))
    const projected = records.map(row => Object.fromEntries(list.fields.map(key => [key, row[key]])))
    assert.deepEqual(projected.map(row => row.id), ['1', '2'])
    assert.deepEqual(projected.map(row => row.due), dates)
    assert.doesNotMatch(JSON.stringify(projected), /private/)
  })

  test(id + ' keeps missing check times and source retry delays separate from empty results', () => {
    const labels = nodes.filter(node => node.source && node.type === 'text')
    assert.deepEqual(labels.map(node => node.fields), [['project'], ['asOf'], ['retryAfter']])
    for (const node of labels) {
      const [key] = node.fields
      assert.ok(op.output.properties[key])
      assert.match(node.columns[key].label, /^@l10n:tile\./)
    }
    // At 300 pt in large type, the device-time label and timestamp
    // each need their own line. The cutoff zone stays independent.
    const checked = widget.layout.find(node => node.type === 'stack' && node.children.includes(labels[1]))
    assert.deepEqual(checked.children, [{ type: 'text', text: '@l10n:tile.checked' }, labels[1]])
    assert.deepEqual(labels[1].columns.asOf, { label: '@l10n:tile.checked', format: 'dateTime', timeZone: 'local' })
    assert.deepEqual(labels[2].columns.retryAfter, {
      label: '@l10n:tile.retry', format: 'decimal', scale: 0, unit: '@l10n:tile.seconds'
    })
    // Connected-account warnings are rendered by the native dashboard from
    // status. Missing values must never use a row or configured time as a default.
    const statuses = ['empty', 'offline', 'ok', 'partial', 'rateLimited']
    assert.deepEqual(op.output.properties.status.enum.toSorted(), statuses)
    const prefix = id === 'trello' ? '@l10n:tile.' : '@l10n:tile.pending.'
    assert.equal(widget.emptyState, prefix + 'empty')
    assert.equal(widget.errorState, prefix + 'error')
    assert.equal(nodes.find(n => n.text === '@l10n:tile.more').type, 'text')
    for (const node of nodes) {
      if (node.arguments) assert.deepEqual(node.arguments, { zone: '$state.zone' })
      if (node.text) assert.match(node.text, /^@l10n:tile\./)
    }
  })
}
