-- 2026-11-30：讓網站訪客按「👍 這裡正確」能真的存進資料庫
--
-- 問題：upvote_smoking_area() 以呼叫者（anon）權限執行，而 anon 沒有 smoking_areas 的
--      UPDATE 權限（RLS 也不開放匿名修改），所以每次呼叫都是 permission denied。
-- 修正：改為 security definer（以函式擁有者權限執行），但函式本身只做一件事——
--      對「已核准」的吸菸區 upvotes + 1，訪客仍無法修改其他任何欄位或資料。
--      同時回傳新的票數，讓網站直接顯示。
--
-- 用法：整段貼到 Supabase → SQL Editor → Run。可重複執行。

drop function if exists public.upvote_smoking_area(uuid);

create function public.upvote_smoking_area(area_id uuid)
returns integer
language sql
security definer
set search_path = public
as $$
  update public.smoking_areas
     set upvotes = upvotes + 1
   where id = area_id
     and status = 'approved'
  returning upvotes;
$$;

revoke all on function public.upvote_smoking_area(uuid) from public;
grant execute on function public.upvote_smoking_area(uuid) to anon, authenticated, service_role;
