-- Exporting is an explicit capability, independent of consultation.
-- The existing system-profile policy assigns new capabilities only to its
-- administrative profiles. Other users require an authorized explicit grant.
INSERT INTO permissions(key) VALUES ('datos.exportar'),('datos.exportar_personales');
