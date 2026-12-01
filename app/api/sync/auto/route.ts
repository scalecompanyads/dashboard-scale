import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { runAutoSync } from "@/lib/sync";

// Mesmo teto da rota manual — a rodada é a mesma, só que com trava.
export const maxDuration = 300;

// Chamada sozinha, a cada minuto, por cada dashboard aberto
// (components/live-refresh.tsx). A trava por fonte em runAutoSync garante
// que N telas abertas resultem em no máximo uma rodada por intervalo, então
// a maioria destas chamadas termina em milissegundos com tudo "skipped".
//
// Exige sessão, como a do botão "Atualizar": sem isso, qualquer um na
// internet poderia manter a sincronização girando.
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const results = await runAutoSync();
    const changed = results.some((r) => r.ok && r.changed);
    const hasError = results.some((r) => !r.ok);
    return NextResponse.json({ changed, results }, { status: hasError ? 207 : 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
