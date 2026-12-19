import test from 'node:test'
import assert from 'node:assert/strict'
import { resultMediaKind, resultMediaProblem, fileSize } from '../src/lib/resultMedia.js'

test('accepts photos and videos only', () => {
  assert.equal(resultMediaKind('image/jpeg'), 'image')
  assert.equal(resultMediaKind('video/mp4'), 'video')
  assert.equal(resultMediaKind('application/pdf'), null)
  assert.match(resultMediaProblem({ type: 'application/pdf', size: 10 }), /Only photos and videos/)
  assert.equal(resultMediaProblem({ type: 'image/png', size: 1000 }), null)
})

test('enforces size limits', () => {
  assert.match(resultMediaProblem({ type: 'image/png', size: 11 * 1024 * 1024 }), /10 MB/)
  assert.equal(resultMediaProblem({ type: 'video/mp4', size: 40 * 1024 * 1024 }), null)
  assert.match(resultMediaProblem({ type: 'video/mp4', size: 51 * 1024 * 1024 }), /50 MB/)
  assert.equal(fileSize(2048), '2 KB')
})
