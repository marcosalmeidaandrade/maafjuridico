export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método não permitido. Use POST." });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 55000);

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const alias = String(body.alias || "").trim();
    const numeroProcesso = String(body.numeroProcesso || "").replace(/\D/g, "");

    if (!/^api_publica_[a-z0-9_]+$/i.test(alias)) {
      return res.status(400).json({ error: "Alias de tribunal inválido." });
    }
    if (numeroProcesso.length !== 20) {
      return res.status(400).json({ error: "Número CNJ deve conter 20 dígitos." });
    }

    const upstreamUrl = `https://api-publica.datajud.cnj.jus.br/${alias}/_search`;
    const upstreamResp = await fetch(upstreamUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "APIKey cDZHYzlZa0JadVREZDJCendQbXY6SkJlTzNjLV9TRENyQk1RdnFKZGRQdw=="
      },
      body: JSON.stringify({
        query: { match: { numeroProcesso } },
        _source: ["numeroProcesso", "tribunal", "classe", "assuntos", "orgaoJulgador", "movimentos"],
        size: 1
      }),
      signal: controller.signal
    });

    const data = await upstreamResp.json().catch(() => ({}));
    return res.status(upstreamResp.status).json(data);
  } catch (err) {
    if (err?.name === "AbortError") {
      return res.status(504).json({
        error: "Não foi possível fazer a leitura por motivo de não retorno do CNJ dentro do tempo limite de 60 segundos."
      });
    }
    return res.status(502).json({
      error: err?.message || "Não foi possível fazer a leitura por motivo de não retorno do CNJ."
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
