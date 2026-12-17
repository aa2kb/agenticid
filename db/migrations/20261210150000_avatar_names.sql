-- Avatars take the names of the approved Agents mockup. Data only: no table or column changes.
UPDATE `agents` SET
  `avatar_shape` = CASE `avatar_shape` WHEN 'pebble' THEN 'round' WHEN 'bean' THEN 'soft' WHEN 'puff' THEN 'cloud' WHEN 'drop' THEN 'clover' WHEN 'petal' THEN 'star' WHEN 'wave' THEN 'ripple' WHEN 'bloom' THEN 'clover' ELSE `avatar_shape` END,
  `avatar_eyes` = CASE `avatar_eyes` WHEN 'wide' THEN 'oval' WHEN 'sleepy' THEN 'relaxed' WHEN 'happy' THEN 'oval' WHEN 'wink' THEN 'round' WHEN 'focus' THEN 'oval' ELSE `avatar_eyes` END,
  `avatar_color` = CASE `avatar_color` WHEN 'indigo' THEN 'blue' WHEN 'sky' THEN 'blue' WHEN 'teal' THEN 'emerald' WHEN 'slate' THEN 'violet' ELSE `avatar_color` END
WHERE `avatar_shape` IN ('pebble','bean','puff','drop','petal','wave','bloom')
  OR `avatar_eyes` IN ('wide','sleepy','happy','wink','focus')
  OR `avatar_color` IN ('indigo','sky','teal','slate');
