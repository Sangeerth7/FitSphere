import api from './api';

export async function fetchAll(endpoint, extraParams = {}) {
  const rows = [];
  let page = 1;
  for (;;) {
    const { data } = await api.get(endpoint, {
      params: { page, page_size: 100, ...extraParams },
    });
    if (Array.isArray(data)) return data;
    const results = data?.results || [];
    rows.push(...results);
    if (!data?.next) return rows;
    page += 1;
    if (page > 25) return rows;
  }
}
