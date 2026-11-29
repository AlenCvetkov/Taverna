CREATE TABLE Karticka(
 KartickaID INTEGER PRIMARY KEY,LiceID INTEGER NOT NULL REFERENCES Lice(LiceID),
 KodHash TEXT NOT NULL,Oznaka TEXT NOT NULL,PosledniZnaci TEXT NOT NULL,
 Aktivna INTEGER NOT NULL DEFAULT 1 CHECK(Aktivna IN(0,1)),
 DodelenaNa TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 DodelilDirektorID INTEGER NOT NULL REFERENCES Direktor(DirektorID),DeaktiviranaNa TEXT,
 UNIQUE(KartickaID,LiceID)
);
CREATE UNIQUE INDEX attendance_active_card ON Karticka(KodHash) WHERE Aktivna=1;
CREATE UNIQUE INDEX attendance_person_card ON Karticka(LiceID) WHERE Aktivna=1;
CREATE TABLE Prisustvo(
 PrisustvoID INTEGER PRIMARY KEY,LiceID INTEGER NOT NULL REFERENCES Lice(LiceID),
 VlezNa TEXT NOT NULL CHECK(julianday(VlezNa) IS NOT NULL),
 IzlezNa TEXT CHECK(IzlezNa IS NULL OR (julianday(IzlezNa) IS NOT NULL AND julianday(IzlezNa)>=julianday(VlezNa))),
 UNIQUE(PrisustvoID,LiceID)
);
CREATE UNIQUE INDEX attendance_one_open_session ON Prisustvo(LiceID) WHERE IzlezNa IS NULL;
CREATE INDEX attendance_session_time ON Prisustvo(VlezNa);
CREATE TABLE Cekiranje(
 CekiranjeID INTEGER PRIMARY KEY,PrisustvoID INTEGER NOT NULL,LiceID INTEGER NOT NULL,KartickaID INTEGER NOT NULL,
 Vid TEXT NOT NULL CHECK(Vid IN('in','out')),Vreme TEXT NOT NULL CHECK(julianday(Vreme) IS NOT NULL),
 EvidentiralDirektorID INTEGER NOT NULL REFERENCES Direktor(DirektorID),
 FOREIGN KEY(PrisustvoID,LiceID) REFERENCES Prisustvo(PrisustvoID,LiceID),
 FOREIGN KEY(KartickaID,LiceID) REFERENCES Karticka(KartickaID,LiceID),UNIQUE(PrisustvoID,Vid)
);
CREATE INDEX attendance_person_event ON Cekiranje(LiceID,CekiranjeID);
CREATE TABLE CekiranjeBaranje(
 BaranjeID TEXT PRIMARY KEY,CekiranjeID INTEGER NOT NULL REFERENCES Cekiranje(CekiranjeID),
 DirektorID INTEGER NOT NULL REFERENCES Direktor(DirektorID),KodHash TEXT NOT NULL
);
CREATE VIEW PrisustvoPregled AS
SELECT p.PrisustvoID,p.LiceID,l.Ime,l.Pozicija,l.Sifra,p.VlezNa,p.IzlezNa,
 CASE WHEN p.IzlezNa IS NULL THEN 1 ELSE 0 END AS Prisuten,
 MAX(0,CAST(ROUND((julianday(COALESCE(p.IzlezNa,strftime('%Y-%m-%dT%H:%M:%fZ','now')))-julianday(p.VlezNa))*86400) AS INTEGER)) AS TraenjeSekundi
FROM Prisustvo p JOIN Lice l ON l.LiceID=p.LiceID;
