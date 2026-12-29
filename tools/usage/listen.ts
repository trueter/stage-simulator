// Shows the usage numbers of the page or the app as they arrive, in place of PostHog, to try them: node tools/usage/listen.ts [port]. What they are: docs/usage.md
import http from 'node:http'

const port = Number(process.argv[2] ?? 8099)
http.createServer((request, answer) => {
  answer.setHeader('Access-Control-Allow-Origin', '*'); answer.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  let text = ''; request.on('data', part => { text += part }); request.on('end', () => {
    if (request.method === 'POST') { try { for (const { event, properties } of JSON.parse(text).batch) console.log(event, JSON.stringify(properties)) } catch { console.log('Not readable:', text) } }
    answer.end('{}')
  })
}).listen(port, '127.0.0.1', () => { console.log(`Waiting for usage numbers at http://127.0.0.1:${port}`) })
