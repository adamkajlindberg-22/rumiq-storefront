-- Studio Plus: 50 bilder i månaden i stället för 100 (grundaren 24 dec). Inga abonnemang fanns när den kördes.
update public.plans set monthly_images = 50 where id = 'plus';
