import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import fixtures from './fixtures/contracts.json' with {type: 'json'}

const read = file => JSON.parse(readFileSync(new URL('../component/' + file, import.meta.url)))
const flatten = nodes => nodes.flatMap(node => [node, ...flatten(node.children ?? [])])
const sourceLists = {asana: 'tasks', trello: 'cards', jira: 'issues'}
const nativeOnly = {
  asana: [],
  trello: ['placement', 'move'],
  jira: ['types', 'fields', 'transitions', 'form', 'create', 'transition']
}
function resolve(action, state, result) {
  return Object.fromEntries(Object.entries(action.input).map(([field, path]) => {
    const [, scope, name] = /^\$(state|result)\.([A-Za-z]+)$/.exec(path)
    const value = (scope === 'state' ? state : result)?.[name]
    assert.equal(typeof value, 'string', path)
    return [field, value]
  }))
}

for (const [source, list] of Object.entries(sourceLists)) {
  const view = read('views/' + source + '.json')
  const ops = read('connectors/' + source + '.json').operations
  const nodes = flatten(view.layout)
  const actions = Object.fromEntries(view.actions.map(a => [a.id, a]))
  const controls = nodes.filter(n => n.action && n.type !== 'result')
  const result = id => nodes.find(n => n.type === 'result' && n.action === id)
  const example = op => fixtures.find(f => f.connector === source && f.operation === op &&
    f.caller === 'view' && f.expect === 'accept' && f.output?.status === 'ok')
  const resource = example(list).input.resource

  test(source + ' performs no automatic reads or writes, even when the page is opened from a widget', () => {
    assert.equal(view.presentationVersion, 4)
    assert.equal(view.title, '@l10n:view.' + source + '.name')
    for (const key of ['chat', 'dataSources', 'refresh', 'navigation']) assert.ok(!(key in view))
    for (const node of nodes) {
      assert.ok(!node.reference && !node.documents && !node.asset && !node.target)
      for (const key of ['title', 'text', 'accessibility']) if (key in node) assert.match(node[key], /^@l10n:/)
    }
    assert.equal(view.state.resource, '')
    assert.equal(view.state.selected, false)
    for (const key of ['id', 'previous', 'version', 'projectResource', 'formVersion', 'positionVersion']) {
      assert.ok(!nodes.some(n => n.id === key))
    }
    for (const op of ops.filter(o => o.execution.action === 'read')) {
      assert.equal(actions[op.id].operation, op.id)
      assert.deepEqual(Object.keys(actions[op.id].input).sort(), Object.keys(op.input.properties).sort())
      assert.equal(controls.some(n => n.action === op.id), !nativeOnly[source].includes(op.id))
      const projection = result(op.id)
      assert.equal(projection.itemsKey, 'items')
      assert.deepEqual(Object.keys(projection.columns), projection.fields)
      for (const field of projection.fields) assert.ok(op.output.properties.items.items.properties[field])
    }
  })

  test(source + ' filters submit native IDs, explicit time zone and page without changing the object to edit', () => {
    const period = nodes.find(n => n.id === 'period')
    assert.deepEqual(period.options, ['mine', 'upcoming', 'all'])
    assert.equal(period.optionLabels.length, 3)
    const params = resolve(actions[list], {...view.state, resource})
    assert.deepEqual([params.period, params.zone, params.page], ['upcoming', 'UTC', '1'])
    const filters = {resource, member: '123', period: 'mine', zone: 'Asia/Shanghai', through: '2027-01-01', page: '2'}
    if (source !== 'jira') filters.section = ''
    if (source === 'asana') filters.also = '12003,12004'
    for (const name in filters) assert.ok(nodes.some(n => n.id === name))
    assert.deepEqual(resolve(actions[list], {...view.state, ...filters, targetMember: '456'}), filters)
    for (const op of [list, 'detail']) {
      for (const name of ['id', 'title', 'state', 'due', 'dueKind', 'memberName', 'updated', 'link', 'version']) {
        assert.ok(result(op).fields.includes(name), op + '.' + name)
      }
    }
    assert.ok(flatten(nodes.find(n => n.visibleWhen === 'selected').children).some(n => n.action === 'detail'))
    const projectResource = source === 'asana' ? 'asana.12001.12003' : resource
    assert.deepEqual(resolve(actions.detail, {resource, projectResource, id: '123'}), {resource: projectResource, id: '123'})
    if (source === 'asana') {
      assert.ok(result(list).fields.includes('projectResource'))
      assert.ok(result('detail').fields.includes('shared'))
      assert.ok(result('subtasks').fields.includes('link'))
      assert.equal(actions.subtasks.input.resource, '$state.projectResource')
    } else if (source === 'trello') {
      assert.ok(result('detail').fields.includes('checklist'))
      assert.ok(result(list).fields.includes('labels'))
      assert.ok(result('comments').fields.includes('link'))
    } else {
      assert.ok(result('detail').fields.includes('key'))
      assert.ok(result('form').fields.includes('choices'))
    }
  })
}

for (const [source, list] of Object.entries(sourceLists)) {
  const page = read('views/' + source + '.json')
  const nodes = flatten(page.layout)
  const selected = flatten(nodes.find(n => n.visibleWhen === 'selected').children)
  const controls = nodes.filter(n => n.action && n.type !== 'result')
  const actions = Object.fromEntries(page.actions.map(a => [a.id, a]))
  const ops = read('connectors/' + source + '.json').operations

  test(source + ' leaves specialized gestures and dynamic forms under host control', () => {
    assert.deepEqual(page.actions.map(a => a.id).sort(), ops.map(o => o.id).sort())
    for (const op of ops) {
      const action = actions[op.id]
      assert.equal(action.operation, op.id)
      const outputs = nodes.filter(n => n.type === 'result' && n.action === op.id)
      assert.equal(outputs.length, 1)
      assert.equal(outputs[0].itemsKey, 'items')
      assert.deepEqual(Object.keys(outputs[0].columns), outputs[0].fields)
      for (const key of outputs[0].fields) assert.ok(op.output.properties.items.items.properties[key])
      const native = nativeOnly[source].includes(op.id)
      assert.equal(controls.some(n => n.action === op.id), !native)
      assert.deepEqual(Object.keys(action.input).sort(), Object.keys(op.input.properties).sort())
      if (native || op.id === list) {
        for (const [key, ref] of Object.entries(action.input)) {
          assert.equal(ref, '$state.' + key)
          assert.equal(typeof page.state[key], 'string')
        }
      }
    }
    for (const key of ['type', 'typeName', 'formVersion', 'values', 'transition', 'transitionName',
      'from', 'to', 'after', 'afterName', 'before', 'beforeName', 'positionVersion']) {
      assert.ok(!nodes.some(n => n.id === key))
    }
  })

  test(source + ' sends the selected identity and exact target independently of the filter', () => {
    for (const op of ops.filter(o => o.execution.action !== 'read')) {
      const action = actions[op.id]
      const sample = fixtures.find(f => f.connector === source && f.operation === op.id &&
        f.caller === 'view' && f.expect === 'accept' && f.output?.status === 'ok')
      const params = sample.input
      const fields = {...page.state, ...params}
      if (op.id !== 'create') {
        for (const key of ['id', 'version', 'previous']) assert.equal(action.input[key], '$state.' + key)
        if (!nativeOnly[source].includes(op.id)) {
          assert.ok(selected.some(n => n.type === 'button' && n.action === op.id))
        }
        if (source === 'asana') {
          fields.projectResource = params.resource
          fields.resource = 'asana.12001.99999'
        }
      }
      if (op.id === 'assign') {
        fields.targetMember = fields.member
        fields.targetMemberName = fields.memberName
        fields.member = 'unrelatedMember'
        delete fields.memberName
      }
      if ((op.id === 'move' && source === 'asana') || (op.id === 'create' && source === 'trello')) {
        fields.targetSection = fields.section
        fields.targetSectionName = fields.sectionName
        fields.section = 'unrelatedSection'
        delete fields.sectionName
      }
      const result = {}
      if (op.id === 'create' && source !== 'jira') {
        assert.equal(action.input.projectVersion, '$result.projectVersion')
        result.projectVersion = params.projectVersion
        delete fields.projectVersion
        assert.throws(() => resolve(action, fields), /projectVersion/)
      }
      const expected = {...params}
      if ('values' in action.input) expected.values ??= ''
      assert.deepEqual(resolve(action, fields, result), expected)
      const projection = nodes.find(n => n.type === 'result' && n.action === op.id)
      for (const key of ['id', 'title', 'link']) assert.ok(projection.fields.includes(key))
      if (op.id === 'comment') assert.ok(projection.fields.includes('comment'))
    }
  })
}
