import { locale, t } from './i18n.js';

export const groupColors = {
  ice: ['Jégkék', '#8fbce9'],
  teal: ['Türkiz', '#59b9bd'],
  mint: ['Menta', '#77c9ac'],
  sage: ['Zsálya', '#92b27a'],
  gold: ['Arany', '#d4b56e'],
  amber: ['Borostyán', '#d5935f'],
  copper: ['Réz', '#c77d76'],
  rose: ['Rózsa', '#ce88a7'],
  plum: ['Szilva', '#bc87bf'],
  lilac: ['Levendula', '#a198d9'],
  blue: ['Acélkék', '#798fd1'],
  silver: ['Ezüst', '#aeb8c6'],
};

export const defaultGroupColor = 'ice';
export const defaultGroupOpacity = 16;
export const minGroupOpacity = 8;
export const maxGroupOpacity = 36;
export const maxGroupNameLength = 64;

export function nextGroupName(groups) {
  const names = new Set(groups.map(({ name }) => name.toLocaleLowerCase(locale())));
  let number = 1;
  let name;
  do {
    name = t('Csoport {0}', String(number++).padStart(2, '0'));
  } while (names.has(name.toLocaleLowerCase(locale())));
  return name;
}

export function withoutGroupMembers(groups, removed) {
  return groups.flatMap((group) => {
    const members = group.members.filter((id) => !removed.has(id));
    if (!members.length) return [];
    return [members.length === group.members.length ? group : { ...group, members }];
  });
}

export function readCardGroups(value, cardIds) {
  if (!Array.isArray(value)) return [];
  const remaining = new Set(cardIds);
  const groupIds = new Set();
  const groups = [];
  for (const item of value) {
    if (!remaining.size) break;
    if (typeof item?.id !== 'string' || !item.id || groupIds.has(item.id) || !Array.isArray(item.members)) continue;
    const members = item.members.filter((id) => remaining.delete(id));
    if (!members.length) continue;
    groupIds.add(item.id);
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, maxGroupNameLength) : '';
    groups.push({
      id: item.id,
      members,
      name: name || nextGroupName(groups),
      color: typeof item.color === 'string' && Object.hasOwn(groupColors, item.color) ? item.color : defaultGroupColor,
      opacity: Number.isFinite(item.opacity) ? Math.min(maxGroupOpacity, Math.max(minGroupOpacity, Math.round(item.opacity))) : defaultGroupOpacity,
    });
  }
  return groups;
}
