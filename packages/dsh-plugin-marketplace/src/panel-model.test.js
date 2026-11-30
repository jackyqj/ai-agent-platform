import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  badgeCount, catalogItems, filterCatalog, loginCommand, rowAction, stateLabel,
} from './panel-model.js'

test('badgeCount is zero when every missing row has been applied', () => {
  assert.equal(badgeCount({
    skills: [{ state: 'current' }],
    agents: [{ state: 'conflict' }],
  }), 0)
})

test('loginCommand uses the saved server URL or a placeholder', () => {
  assert.equal(
    loginCommand('http://cp/api'),
    'dsh-biene login --server http://cp/api --token <JWT>',
  )
  assert.match(loginCommand(''), /控制面URL/)
})

test('rowAction exposes apply or update only for missing and update', () => {
  assert.equal(rowAction('missing'), 'apply')
  assert.equal(rowAction('update'), 'update')
  assert.equal(rowAction('current'), null)
  assert.equal(rowAction('conflict'), null)
})

test('stateLabel is the Chinese chip copy', () => {
  assert.equal(stateLabel('missing'), '未应用')
  assert.equal(stateLabel('current'), '已应用')
  assert.equal(stateLabel('update'), '可更新')
  assert.equal(stateLabel('conflict'), '冲突')
})

test('catalogItems flattens skills and agents with kind keys', () => {
  const items = catalogItems({
    skills: [{ slug: 'leave', title: '请假', state: 'missing' }],
    agents: [{ id: 'hr', title: 'HR', state: 'update' }],
  })
  assert.equal(items.length, 2)
  assert.equal(items[0].kind, 'skill')
  assert.equal(items[0].key, 'leave')
  assert.equal(items[1].kind, 'agent')
  assert.equal(items[1].key, 'hr')
})

test('filterCatalog matches kind tabs and free-text over title/summary/tags', () => {
  const items = [
    { kind: 'skill', key: 'a', title: '请假 FAQ', summary: '制度问答', tags: ['hr'], state: 'missing' },
    { kind: 'agent', key: 'b', title: '绘本解析', summary: '亲子伴读', tags: [], state: 'current' },
    { kind: 'agent', key: 'c', title: '客服话术', summary: '家长回复', tags: ['cs'], state: 'update' },
  ]
  assert.equal(filterCatalog(items, { kind: 'skill' }).length, 1)
  assert.equal(filterCatalog(items, { kind: 'agent' }).length, 2)
  assert.equal(filterCatalog(items, { kind: 'actionable' }).length, 2)
  assert.deepEqual(
    filterCatalog(items, { query: '制度' }).map((r) => r.key),
    ['a'],
  )
  assert.deepEqual(
    filterCatalog(items, { query: 'cs', kind: 'agent' }).map((r) => r.key),
    ['c'],
  )
  assert.equal(filterCatalog(items, { query: '不存在' }).length, 0)
})
