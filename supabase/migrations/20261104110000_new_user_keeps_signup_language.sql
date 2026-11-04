-- A new account from a Swedish browser got "Good evening, Marek": profiles.language_preference defaults to 'en',
-- handle_new_user did not set it, and the app switches to the profile's language right after sign-in (nattprov
-- 3 nov, kortet nattprov-nya-konton-blir-engelska). Now the language the person signed up in (signUp metadata
-- language_preference) is stored; without it (Google sign-in, magic link) the column is NULL and the app writes
-- the language it is showing on the first load, instead of switching to English. Existing rows are untouched.
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  signup_language text := NEW.raw_user_meta_data->>'language_preference';
BEGIN
  INSERT INTO public.profiles (user_id, name, email, is_system_admin, language_preference)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', 'User'),
    NEW.email,
    -- Automatically grant system admin to specific email
    CASE WHEN NEW.email = 'carl.palmquist@gmail.com' THEN TRUE ELSE FALSE END,
    CASE WHEN signup_language ~ '^[a-z]{2}$' THEN signup_language ELSE NULL END
  );
  RETURN NEW;
END;
$function$;
