-- Barbearia Dom Gabriel (Birigui). Rode no SQL Editor do Supabase depois do supabase.sql.
-- Preços tirados da agenda atual deles. Horários dos barbeiros são provisórios: ajuste no painel.
do $$ declare sid uuid; begin
  if exists(select 1 from salons where slug = 'dom-gabriel') then raise notice 'já existe'; return; end if;
  insert into salons (slug, name, city, address, whatsapp, plan, paid_until, logo) values ('dom-gabriel', 'Barbearia Dom Gabriel', 'Birigui - SP', 'Rua Nilo Peçanha, 410 - Centro', '18996482162', 79, local_today() + 30, 'saloes/dom-gabriel-logo.jpg') returning id into sid;
  insert into services (salon_id, category, name, dur, price) values
    (sid, 'Barba', 'Barba', 30, 53),
    (sid, 'Barba', 'Pigmentação barba', 10, 25),
    (sid, 'Cabelo', 'Acabamento', 10, 25),
    (sid, 'Cabelo', 'Botox', 10, 100),
    (sid, 'Cabelo', 'Cabelo', 30, 55),
    (sid, 'Combo', 'Cabelo + barba', 60, 86),
    (sid, 'Combo', 'Cabelo + barba + sobrancelha', 60, 100),
    (sid, 'Combo', 'Cabelo + sobrancelha', 30, 68),
    (sid, 'Combo', 'Barba + pigmentação', 30, 65),
    (sid, 'Combo', 'Depilação nariz + orelha', 10, 35),
    (sid, 'Combo', '4 cabelos', 30, 170),
    (sid, 'Combo', '4 barbas', 30, 160),
    (sid, 'Combo', '2 cabelos + 4 barbas', 30, 230),
    (sid, 'Depilação', 'Depilação nariz', 5, 20),
    (sid, 'Depilação', 'Depilação orelha', 5, 20),
    (sid, 'Sobrancelha', 'Sobrancelha', 5, 22);
  insert into pros (salon_id, name, days, start_t, end_t, lunch_start, lunch_end) values
    (sid, 'Gabriel', '{2,3,4,5,6}', '09:00', '19:00', '12:00', '13:00'),
    (sid, 'Ítalo', '{2,3,4,5,6}', '09:00', '19:00', '12:00', '13:00');
end $$;
-- Depois troque pelo e-mail que o Gabriel vai usar para entrar no painel:
-- update salons set owner_email = lower('email-do-gabriel@gmail.com') where slug = 'dom-gabriel';
