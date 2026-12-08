import { execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'

const rootDir = process.cwd()
const outDir = path.join(rootDir, 'dist')
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'

const apps = [
  {
    name: 'homePage',
    dir: 'homePage',
    target: '',
    env: {
      VITE_ADMIN_APP_URL: '/admin',
      VITE_SECRETARY_APP_URL: '/secretary',
      VITE_TEACHER_APP_URL: '/teacher',
      VITE_STUDENT_APP_URL: '/student',
    },
  },
  {
    name: 'admin',
    dir: 'admin',
    target: 'admin',
    env: { VITE_BASE_PATH: '/admin/' },
  },
  {
    name: 'secetary',
    dir: 'secetary',
    target: 'secretary',
    env: { VITE_BASE_PATH: '/secretary/' },
  },
  {
    name: 'teacher',
    dir: 'teacher',
    target: 'teacher',
    env: { VITE_BASE_PATH: '/teacher/' },
  },
  {
    name: 'student',
    dir: 'student',
    target: 'student',
    env: { VITE_BASE_PATH: '/student/' },
  },
]

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

for (const app of apps) {
  const appDir = path.join(rootDir, app.dir)
  const nodeModulesDir = path.join(appDir, 'node_modules')
  if (!existsSync(nodeModulesDir)) {
    console.log(`\n==> Installing dependencies for ${app.name}...`)
    execSync(`${npmCmd} ci`, { cwd: appDir, stdio: 'inherit' })
  }

  console.log(`\n==> Building ${app.name}...`)
  execSync(`${npmCmd} run build`, {
    cwd: appDir,
    stdio: 'inherit',
    env: { ...process.env, ...app.env },
  })

  const appDist = path.join(appDir, 'dist')
  const destination = app.target ? path.join(outDir, app.target) : outDir
  mkdirSync(destination, { recursive: true })
  cpSync(appDist, destination, { recursive: true })
}

console.log('\n==> Combined Vercel demo build ready in ./dist')
