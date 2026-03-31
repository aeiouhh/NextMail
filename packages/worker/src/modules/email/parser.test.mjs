import test from 'node:test'
import assert from 'node:assert/strict'

import { extractEmailContent } from './parser.ts'

test('extractEmailContent decodes UTF-8 quoted-printable plain text', async () => {
  const raw = [
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: quoted-printable',
    '',
    '=E4=BD=A0=E5=B7=B2=E8=8E=B7=E9=82=80=E5=8A=A0=E5=85=A5 ChatGPT Business =E5=B7=A5=E4=BD=9C=E7=A9=BA=E9=97=B4=E3=80=82'
  ].join('\r\n')

  const result = await extractEmailContent({ raw })

  assert.equal(result.text, '你已获邀加入 ChatGPT Business 工作空间。')
  assert.match(result.html, /你已获邀加入 ChatGPT Business 工作空间。/)
})

test('extractEmailContent repairs UTF-8 mojibake plain text bodies', async () => {
  const raw = [
    'Content-Type: text/plain; charset=UTF-8',
    '',
    'ä½ å·²è·éå å¥ ChatGPT Business å·¥ä½ç©ºé´ã'
  ].join('\r\n')

  const result = await extractEmailContent({ raw })

  assert.equal(result.text, '你已获邀加入 ChatGPT Business 工作空间。')
  assert.match(result.html, /你已获邀加入 ChatGPT Business 工作空间。/)
})
