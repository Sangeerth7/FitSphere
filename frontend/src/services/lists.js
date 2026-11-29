import api from "./api";
import { getRows } from "../utils/response";

export async function fetchAll(endpoint, extraParams = {}) {
  const rows = [];
  let page = 1;

  for (;;) {
    const { data } = await api.get(endpoint, {
      params: { page, page_size: 200, ...extraParams },
    });
    if (Array.isArray(data)) return data;
    rows.push(...getRows(data));
    if (!data?.next) return rows;
    page += 1;
    if (page > 25) return rows;
  }
}
