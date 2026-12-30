import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'))
if (
  Object.keys(dependencies).some((name) => !existsSync('node_modules/' + name + '/package.json'))
) {
  execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { stdio: 'inherit' })
}
