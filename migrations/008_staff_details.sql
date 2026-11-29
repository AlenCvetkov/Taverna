-- Existing/bootstrap accounts remain NULL until the director fills in their details.
-- New employees created through the application require salary and phone.
ALTER TABLE Lice ADD COLUMN Plata INTEGER
 CHECK(Plata IS NULL OR (typeof(Plata)='integer' AND Plata>=0 AND Plata<=9007199254740991));
ALTER TABLE Lice ADD COLUMN Email TEXT
 CHECK(Email IS NULL OR (typeof(Email)='text' AND length(Email) BETWEEN 3 AND 254));
ALTER TABLE Lice ADD COLUMN TelefonskiBroj TEXT
 CHECK(TelefonskiBroj IS NULL OR (typeof(TelefonskiBroj)='text' AND length(TelefonskiBroj) BETWEEN 7 AND 40));
