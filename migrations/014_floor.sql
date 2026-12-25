CREATE TABLE FloorRevision (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL);
INSERT INTO FloorRevision VALUES(1,1);
CREATE TABLE FloorMark (
 id INTEGER PRIMARY KEY, room INTEGER NOT NULL REFERENCES Prostor(id),
 kind TEXT NOT NULL CHECK(kind IN ('line','zone','label')),
 x INTEGER NOT NULL CHECK(x BETWEEN 0 AND 1060), y INTEGER NOT NULL CHECK(y BETWEEN 0 AND 5060),
 x2 INTEGER NOT NULL CHECK(x2 BETWEEN 0 AND 1060), y2 INTEGER NOT NULL CHECK(y2 BETWEEN 0 AND 5060),
 name TEXT NOT NULL CHECK(length(name)<=40));
-- Detect changes from another director, including the older individual edit routes.
CREATE TRIGGER floor_Prostor_INSERT AFTER INSERT ON Prostor BEGIN
 UPDATE FloorRevision SET version=version+1 WHERE id=1;
END;
CREATE TRIGGER floor_Prostor_UPDATE AFTER UPDATE ON Prostor BEGIN
 UPDATE FloorRevision SET version=version+1 WHERE id=1;
END;
CREATE TRIGGER floor_Prostor_DELETE AFTER DELETE ON Prostor BEGIN
 UPDATE FloorRevision SET version=version+1 WHERE id=1;
END;
CREATE TRIGGER floor_Masa_INSERT AFTER INSERT ON Masa BEGIN
 UPDATE FloorRevision SET version=version+1 WHERE id=1;
END;
CREATE TRIGGER floor_Masa_UPDATE AFTER UPDATE ON Masa BEGIN
 UPDATE FloorRevision SET version=version+1 WHERE id=1;
END;
CREATE TRIGGER floor_Masa_DELETE AFTER DELETE ON Masa BEGIN
 UPDATE FloorRevision SET version=version+1 WHERE id=1;
END;
CREATE TRIGGER floor_PozicijaMasa_INSERT AFTER INSERT ON PozicijaMasa BEGIN
 UPDATE FloorRevision SET version=version+1 WHERE id=1;
END;
CREATE TRIGGER floor_PozicijaMasa_UPDATE AFTER UPDATE ON PozicijaMasa BEGIN
 UPDATE FloorRevision SET version=version+1 WHERE id=1;
END;
CREATE TRIGGER floor_PozicijaMasa_DELETE AFTER DELETE ON PozicijaMasa BEGIN
 UPDATE FloorRevision SET version=version+1 WHERE id=1;
END;
CREATE TRIGGER floor_FloorMark_INSERT AFTER INSERT ON FloorMark BEGIN
 UPDATE FloorRevision SET version=version+1 WHERE id=1;
END;
CREATE TRIGGER floor_FloorMark_UPDATE AFTER UPDATE ON FloorMark BEGIN
 UPDATE FloorRevision SET version=version+1 WHERE id=1;
END;
CREATE TRIGGER floor_FloorMark_DELETE AFTER DELETE ON FloorMark BEGIN
 UPDATE FloorRevision SET version=version+1 WHERE id=1;
END;
