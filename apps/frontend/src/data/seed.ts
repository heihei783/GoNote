import { DEMO_EMAIL, DEMO_PASSWORD } from './config';
import type { LocalVault } from './vault';

/**
 * 首次启动的本地中文示例数据，方便开箱体验。
 * 通过 `demo_seeded` 标记保证幂等，可通过 `VITE_SEED_DEMO=0` 关闭。
 */

interface SeedFolder {
  name: string;
  description: string;
  icon: string;
  color: string;
}

interface SeedNote {
  title: string;
  content: string;
  folder?: string;
  tags?: string[];
  pinned?: boolean;
}

const FOLDERS: SeedFolder[] = [
  { name: '财务预算', description: '月度预算、账单复盘与储蓄目标', icon: 'attach_money', color: 'emerald' },
  { name: '日常备忘', description: '生活琐事、购物清单与灵感记录', icon: 'face', color: 'pink' },
  { name: '工作记录', description: '待办事项、项目进度与复盘', icon: 'work', color: 'indigo' },
  { name: '学习笔记', description: '技术沉淀与阅读摘要', icon: 'school', color: 'blue' },
];

const TAGS: Array<{ name: string; color: string }> = [
  { name: '重要', color: 'pink' },
  { name: '待办', color: 'purple' },
  { name: '复盘', color: 'blue' },
  { name: '灵感', color: 'yellow' },
  { name: '省钱', color: 'green' },
];

const NOTES: SeedNote[] = [
  {
    title: '本月记账与预算小贴士',
    folder: '财务预算',
    tags: ['重要', '省钱'],
    pinned: true,
    content:
      '<p>欢迎使用本地开源记账本！所有数据均保存在设备本地 SQLite 数据库中：</p><ul><li>点击底部「记账」即可快速记录每日收支；</li><li>支持一键导出 CSV / JSON 账单文件；</li><li>后续可按需接入本地/云端 Eino AI 助手分析消费习惯。</li></ul>',
  },
  {
    title: '本周购物清单',
    folder: '日常备忘',
    tags: ['待办'],
    content: '<ul><li>牛奶与燕麦</li><li>水果蔬菜</li><li>咖啡豆</li><li>日常洗护用品</li></ul>',
  },
  {
    title: '周末计划',
    folder: '日常备忘',
    tags: ['灵感'],
    content: '<p>整理本周账单，对比餐饮和交通支出，设定下周零花钱上限。</p>',
  },
];

export async function seedDemoVault(vault: LocalVault): Promise<void> {
  if ((await vault.getMeta('demo_seeded')) === '1') return;

  if ((await vault.countAccounts()) > 0) {
    await vault.setMeta('demo_seeded', '1');
    return;
  }

  const { userId } = await vault.seedAccount(DEMO_EMAIL, DEMO_PASSWORD);

  const folderIds = new Map<string, string>();
  for (const folder of FOLDERS) {
    const created = await vault.createFolder(userId, folder);
    folderIds.set(folder.name, created.id);
  }

  const tagIds = new Map<string, string>();
  for (const tag of TAGS) {
    const created = await vault.createTag(userId, tag);
    tagIds.set(tag.name, created.id);
  }

  for (const note of NOTES) {
    const resolvedTags = (note.tags ?? [])
      .map((name) => tagIds.get(name))
      .filter((id): id is string => !!id);

    await vault.createNote(userId, {
      title: note.title,
      content: note.content,
      folder_id: note.folder ? folderIds.get(note.folder) : undefined,
      is_pinned: note.pinned,
      tag_ids: resolvedTags,
    });
  }

  await vault.setMeta('demo_seeded', '1');
}
