ALTER TABLE public.photos
  ADD COLUMN IF NOT EXISTS aspect_ratio DECIMAL(4,2);

COMMENT ON COLUMN public.photos.aspect_ratio IS
  '宽高比 (width/height)，用于瀑布流布局提前计算占位高度';
