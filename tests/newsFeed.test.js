const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')
const JavaScriptObfuscator = require('javascript-obfuscator')
const obfuscatorOptions = require('../obfuscator-options.js')

const source = fs.readFileSync(path.join(__dirname, '../src/assets/js/utils/config.js'), 'utf8')
const rss = `<rss xmlns:content="http://purl.org/rss/1.0/modules/content/"
    xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><item>
    <title>Actualité</title><content:encoded>Article</content:encoded>
    <dc:creator>Équipe</dc:creator><pubDate>Sat, 05 Dec 2026 10:00:00 GMT</pubDate>
    </item></channel></rss>`

function loadConfig(fetch, code = source) {
    const context = {
        fetch,
        require: name => name === '../package.json' ? require('../package.json') : require(name)
    }
    vm.runInNewContext(code.replace(/export\s+default\s+/, ';globalThis.config = '), context)
    return context.config
}

test('la version obfusquée récupère les articles même si le cache du flux échoue', async () => {
    const packagedSource = JavaScriptObfuscator
        .obfuscate(source.replace(/src\//g, 'app/'), obfuscatorOptions).getObfuscatedCode()
    const config = loadConfig(async (url, options) => {
        assert.equal(url, 'https://thefortressofthieves.fr/api/rss')
        if (options?.cache !== 'no-store') throw new TypeError('Failed to fetch')
        return { ok: true, text: async () => rss }
    }, packagedSource)
    const articles = await config.getNews()
    assert.equal(articles.length, 1)
    assert.equal(articles[0].title, 'Actualité')
    assert.equal(articles[0].content, 'Article')
})

test('le chargement du flux signale les erreurs HTTP avant de lire le corps', async () => {
    const config = loadConfig(async () => ({
        ok: false, status: 503, text: async () => assert.fail('Le corps en erreur ne doit pas être lu')
    }))
    await assert.rejects(config.getNews(), /HTTP 503/)
})
