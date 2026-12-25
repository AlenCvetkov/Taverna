CREATE TABLE Prostor(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE);
INSERT INTO Prostor(name) VALUES('Сала'),('Тераса'),('Спрат');
CREATE TABLE PozicijaMasa(
 tableId INTEGER PRIMARY KEY REFERENCES Masa(MasaID),room INTEGER NOT NULL REFERENCES Prostor,
 x INTEGER NOT NULL CHECK(x BETWEEN 0 AND 900),y INTEGER NOT NULL CHECK(y BETWEEN 0 AND 4900),
 shape TEXT NOT NULL CHECK(shape IN('round','square','wide')),size INTEGER NOT NULL CHECK(size BETWEEN 80 AND 140),
 seats INTEGER NOT NULL CHECK(seats BETWEEN 1 AND 16));
CREATE TABLE Restoran(id INTEGER PRIMARY KEY CHECK(id=1),name TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 0,mime TEXT,logo BLOB);
INSERT INTO Restoran(id,name) VALUES(1,'Таверна');
CREATE TABLE Reon(tableId INTEGER PRIMARY KEY REFERENCES Masa(MasaID),person INTEGER NOT NULL REFERENCES Kelner);
CREATE TABLE PlanSmena(id INTEGER PRIMARY KEY,person INTEGER NOT NULL REFERENCES Lice,start TEXT NOT NULL,finish TEXT NOT NULL CHECK(finish>start));
CREATE INDEX plan_person ON PlanSmena(person,start,finish);
CREATE TABLE Dnevnik(id INTEGER PRIMARY KEY,day TEXT NOT NULL,author INTEGER NOT NULL REFERENCES Menager,note TEXT NOT NULL);
CREATE TABLE Nedostapno(product INTEGER PRIMARY KEY REFERENCES Kujna);
CREATE TABLE Popust(bill INTEGER PRIMARY KEY REFERENCES Smetka,author INTEGER NOT NULL REFERENCES Menager,
 kind TEXT NOT NULL CHECK(kind IN('percent','fixed')),amount INTEGER NOT NULL CHECK(amount>0),
 reason TEXT NOT NULL,applied INTEGER NOT NULL DEFAULT 0 CHECK(applied>=0));
-- Split integer and fractional parts so even a large bill never overflows on multiplication.
CREATE VIEW IznosSmetka AS
WITH amounts AS (
 SELECT s.SmetkaID bill,s.Vkupno gross,
 CASE WHEN s.Plateno=1 OR s.Otkazana=1 OR p.bill IS NULL THEN 0
 WHEN p.kind='fixed' THEN p.amount
 ELSE (s.Vkupno/10000)*p.amount+((s.Vkupno%10000)*p.amount+5000)/10000 END cut
 FROM Smetka s LEFT JOIN Popust p ON p.bill=s.SmetkaID)
SELECT bill,gross,CASE WHEN cut<gross THEN cut ELSE 0 END discount,
 gross-CASE WHEN cut<gross THEN cut ELSE 0 END net FROM amounts;
CREATE TABLE PlataPlan(month TEXT NOT NULL,person INTEGER NOT NULL REFERENCES Lice,rate INTEGER NOT NULL CHECK(rate>=0),
 bonus INTEGER NOT NULL CHECK(bonus>=0),base INTEGER NOT NULL CHECK(base>=0),PRIMARY KEY(month,person));
CREATE TABLE Dobavuvac(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE,contact TEXT NOT NULL);
CREATE TABLE Surovina(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE,unit TEXT NOT NULL CHECK(unit IN('ml','g','pcs')),
 minimum INTEGER NOT NULL CHECK(minimum>=0));
CREATE TABLE Normativ(product INTEGER NOT NULL REFERENCES Shank,stock INTEGER NOT NULL REFERENCES Surovina,
 qty INTEGER NOT NULL CHECK(qty>0),PRIMARY KEY(product,stock));
CREATE TABLE Partija(id INTEGER PRIMARY KEY,stock INTEGER NOT NULL REFERENCES Surovina,supplier INTEGER NOT NULL REFERENCES Dobavuvac,
 expiry TEXT NOT NULL,cost INTEGER NOT NULL CHECK(cost>=0),qty INTEGER NOT NULL CHECK(qty>0),
 remaining INTEGER NOT NULL CHECK(remaining BETWEEN 0 AND qty),created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX batch_stock ON Partija(stock,expiry);
CREATE TABLE Dvizenje(id INTEGER PRIMARY KEY,batch INTEGER NOT NULL REFERENCES Partija,delta INTEGER NOT NULL CHECK(delta<>0),
 actor INTEGER NOT NULL REFERENCES Lice,bill INTEGER REFERENCES Smetka,reason TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
