CREATE TRIGGER journal_append BEFORE INSERT ON journal
WHEN NEW.revision <> (SELECT coalesce(max(revision),0)+1 FROM journal)
BEGIN
 SELECT RAISE(ABORT,'revision conflict');
END;
