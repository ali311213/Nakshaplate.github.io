
-- Add individual menu themes for every restaurant.

ALTER TABLE public.restaurants
ADD COLUMN menu_theme jsonb NOT NULL DEFAULT
'{
  "preset": "classic",
  "background": "#faf6ef",
  "primary": "#9a3412",
  "card": "#ffffff"
}'::jsonb;

-- Only the restaurant owner can change their theme.
CREATE OR REPLACE FUNCTION public.save_menu_theme(
  p_restaurant uuid,
  p_preset text,
  p_background text,
  p_primary text,
  p_card text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_role(p_restaurant, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  IF p_preset NOT IN ('classic', 'dark', 'green', 'ocean', 'pink')
     OR p_background !~ '^#[0-9A-Fa-f]{6}$'
     OR p_primary !~ '^#[0-9A-Fa-f]{6}$'
     OR p_card !~ '^#[0-9A-Fa-f]{6}$'
  THEN
    RAISE EXCEPTION 'Invalid theme settings';
  END IF;

  UPDATE public.restaurants
  SET menu_theme = jsonb_build_object(
    'preset', p_preset,
    'background', p_background,
    'primary', p_primary,
    'card', p_card
  )
  WHERE id = p_restaurant;
END;
$$;

REVOKE ALL ON FUNCTION public.save_menu_theme(uuid,text,text,text,text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.save_menu_theme(uuid,text,text,text,text)
TO authenticated;

-- Make saved theme available on the public QR menu.
CREATE OR REPLACE FUNCTION public.public_menu(p_token uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'table', t.label,
    'restaurant', jsonb_build_object(
      'name', r.name,
      'logo', r.logo_path,
      'cover', r.cover_path,
      'theme', r.menu_theme
    ),
    'categories', COALESCE(
      (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.name_en)
       FROM public.categories c
       WHERE c.restaurant_id = r.id), '[]'
    ),
    'dishes', COALESCE(
      (SELECT jsonb_agg(to_jsonb(d) ORDER BY d.name_en)
       FROM public.dishes d
       WHERE d.restaurant_id = r.id
         AND d.available
         AND COALESCE(d.quantity, 1) > 0), '[]'
    ),
    'rating', (
      SELECT jsonb_build_object(
        'average', round(avg(rating), 1),
        'count', count(*)
      )
      FROM public.reviews
      WHERE restaurant_id = r.id AND status = 'published'
    ),
    'reviews', COALESCE(
      (SELECT jsonb_agg(x)
       FROM (
         SELECT rating, comment
         FROM public.reviews
         WHERE restaurant_id = r.id AND status = 'published'
         ORDER BY created_at DESC
         LIMIT 10
       ) x), '[]'
    )
  )
  FROM public.dining_tables t
  JOIN public.restaurants r ON r.id = t.restaurant_id
  WHERE t.token = p_token AND r.status = 'active';
$$;
