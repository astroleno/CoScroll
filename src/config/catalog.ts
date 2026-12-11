import catalog from './catalog.json';

export const PROJECT_CATALOG = catalog;

export function isCatalogProject(id: string) {
  return PROJECT_CATALOG.some(project => project.id === id);
}
