# Minhas finanças

App pessoal de finanças (PWA). Os dados ficam só no aparelho; nada é enviado para cá.

## Horário Marcado (pasta `agenda/`)

Agenda online para salões e barbearias: página de agendamento do cliente (`agenda/#/s/<salao>`),
painel do dono (`agenda/#/painel`) e administrador dos salões clientes (`agenda/#/admin`).
Versão 1 em modo demonstração (dados no aparelho). `agenda/supabase.sql` é o banco da fase 2.

## Contas da casa (pasta `contas/`)

App separado para as contas fixas do casal: moradia, consumo, veículos, impostos (IPVA, IPTU, IR),
seguros, parcelamentos e dívidas, e o que há a receber. Mostra o mês com atrasadas e próximos
vencimentos, custo fixo médio, ano inteiro, quanto reservar para contas anuais, custo por carro/imóvel
e quanto cabe a cada um. Gera lembretes para o Calendário (.ics). Dados só no aparelho, com backup em arquivo.
Endereço: https://enzobosco590-sketch.github.io/Financas/contas/
