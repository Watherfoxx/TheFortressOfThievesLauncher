const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')

const coreDirectory = path.dirname(require.resolve('minecraft-java-core'))
const MinecraftBundle = require(path.join(coreDirectory, 'Minecraft/Minecraft-Bundle.js')).default
const source = fs.readFileSync(path.join(__dirname, '../src/assets/js/panels/home.js'), 'utf8')
    .replace(/^import .*$/gm, '')
    .replace('export default Home;', 'globalThis.Home = Home;')

test('la vérification conserve le fichier local Ixeris absent du manifeste', async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fortress-ixeris-'))
    t.after(() => fs.rmSync(root, { recursive: true, force: true }))
    const configFolder = path.join(root, 'instances/main/config')
    fs.mkdirSync(configFolder, { recursive: true })
    const ixerisConfig = path.join(configFolder, 'ixeris.toml')
    const extraConfig = path.join(configFolder, 'obsolete.toml')
    fs.writeFileSync(ixerisConfig, 'enabledOnWindows = false\n')
    fs.writeFileSync(extraConfig, 'obsolete')

    const instance = { name: 'main', verify: true, ignored: ['saves'], loadder: {
        minecraft_version: '1.20.1', loadder_type: 'forge', loadder_version: '47.4.20'
    } }
    let launchOptions
    class FakeLaunch extends EventEmitter {
        Launch(options) { launchOptions = options }
    }
    const context = vm.createContext({
        require: name => {
            if (name === 'minecraft-java-core') return { Launch: FakeLaunch }
            if (name === 'electron') return { ipcRenderer: { send() {} } }
            return require(name)
        },
        document: { querySelector: () => ({ style: {} }) },
        config: { getInstanceList: async () => [instance] },
        gameDirectoryPath: async () => root,
        process, Buffer, console
    })
    vm.runInContext(source, context)
    const home = new context.Home()
    home.config = {}
    home.db = { readData: async table => table === 'accounts' ? { name: 'Test' } : {
        instance_selct: 'main', launcher_config: {}, game_config: { screen_size: {} },
        java_config: { java_memory: { min: 2, max: 4 } }
    } }
    home.beginGameActivity = home.ensureMicrophoneAccessForMac = async () => true
    home.getHiddenEntries = () => []
    home.applyHiddenAttributes = async () => {}
    await home.startGame()

    assert.equal(launchOptions.verify, true)
    assert.ok(launchOptions.ignored.includes('saves'))
    await new MinecraftBundle(launchOptions).checkFiles([])
    assert.equal(fs.readFileSync(ixerisConfig, 'utf8'), 'enabledOnWindows = false\n')
    assert.equal(fs.existsSync(extraConfig), false)
})
