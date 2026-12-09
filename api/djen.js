export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST" && req.method !== "GET") {
    return res.status(405).json({ error: "Método não permitido. Use POST ou GET." });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 50000);

  try {
    const body = req.method === "POST"
      ? (typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {}))
      : (req.query || {});

    const numeroOab = String(body.numeroOab || "").replace(/\D/g, "");
    const ufOab = String(body.ufOab || "").trim().toUpperCase();
    const nomeAdvogado = String(body.nomeAdvogado || "").trim();
    const numeroProcesso = String(body.numeroProcesso || "").replace(/\D/g, "");
    const siglaTribunal = String(body.siglaTribunal || "").trim().toUpperCase();
    const dataInicio = String(body.dataDisponibilizacaoInicio || "").trim();
    const dataFim = String(body.dataDisponibilizacaoFim || "").trim();
    const pagina = Math.max(1, Number(body.pagina || 1));
    const itensPorPagina = Math.min(50, Math.max(5, Number(body.itensPorPagina || 20)));

    if (!numeroOab && !nomeAdvogado && !numeroProcesso) {
      return res.status(400).json({
        error: "Informe ao menos o número da OAB, o nome do advogado ou o número CNJ do processo."
      });
    }

    const params = new URLSearchParams();
    params.set("pagina", String(pagina));
    params.set("itensPorPagina", String(itensPorPagina));
    if (numeroOab) params.set("numeroOab", numeroOab);
    if (ufOab && /^[A-Z]{2}$/.test(ufOab)) params.set("ufOab", ufOab);
    if (nomeAdvogado) params.set("nomeAdvogado", nomeAdvogado);
    if (numeroProcesso) params.set("numeroProcesso", numeroProcesso);
    if (siglaTribunal) params.set("siglaTribunal", siglaTribunal);
    if (/^\d{4}-\d{2}-\d{2}$/.test(dataInicio)) params.set("dataDisponibilizacaoInicio", dataInicio);
    if (/^\d{4}-\d{2}-\d{2}$/.test(dataFim)) params.set("dataDisponibilizacaoFim", dataFim);

    const upstreamUrl = `https://comunicaapi.pje.jus.br/api/v1/comunicacao?${params.toString()}`;
    const upstreamResp = await fetch(upstreamUrl, {
      method: "GET",
      headers: {
        "Accept": "application/json",
        "User-Agent": "MAAF-Juridico/1.0"
      },
      signal: controller.signal
    });

    const rawText = await upstreamResp.text();
    let data = {};
    try {
      data = JSON.parse(rawText);
    } catch (_) {
      data = { raw: rawText.slice(0, 600) };
    }

    if (!upstreamResp.ok) {
      return res.status(upstreamResp.status).json({
        error: data?.message || data?.error || `O Comunica PJe (CNJ) retornou status ${upstreamResp.status}.`,
        details: data
      });
    }

    return res.status(200).json(data);
  } catch (err) {
    if (err?.name === "AbortError") {
      return res.status(504).json({
        error: "Tempo limite excedido ao aguardar resposta do Comunica PJe / DJEN (CNJ)."
      });
    }
    return res.status(502).json({
      error: err?.message || "Falha ao consultar a API pública do Comunica PJe / DJEN (CNJ)."
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
