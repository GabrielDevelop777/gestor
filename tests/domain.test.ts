import {test} from 'node:test';import assert from 'node:assert/strict';import {addDays,daysLeft,initialTasks,recurring,isDiscardLine,status,nextDate,createEntry} from '../src/domain/model.ts';
test('JBS inclui o dia de recebimento',()=>assert.equal(addDays('2026-11-27',14),'2026-12-11'));
test('prazo em dias corridos',()=>assert.equal(daysLeft('2026-12-11','2026-11-27'),14));
test('12 tarefas iniciais e faxina 08:30',()=>{const tasks=initialTasks('2026-11-29');assert.equal(tasks.length,12);assert.equal(tasks[3].data.hora,'08:30')});
test('recorrência preserva pendências e não duplica no mesmo dia',()=>{const tasks=initialTasks('2026-11-29');const next=recurring(tasks,'2026-11-30');assert.equal(next.length,12);assert.equal(tasks[0].data.status,'Pendente');assert.equal(recurring([...tasks,...next],'2026-11-30').length,0)});
test('atrasos por data e horário',()=>{const e=createEntry('tarefas',{prazo:'2026-11-29',hora:'08:30',status:'Pendente'});assert.equal(status(e,'2026-11-29','08:31'),'Atrasada');assert.equal(status(e,'2026-11-29','08:29'),'Pendente')});
test('OCR aceita Reserva ou Friboi e rejeita outras marcas',()=>{assert.equal(isDiscardLine('123 TD RESERVA FRIBOI 4 KG'),true);assert.equal(isDiscardLine('RESERVA 4 KG'),true);assert.equal(isDiscardLine('FRIBOI 4 KG'),true);assert.equal(isDiscardLine('TD SEARA 3 KG'),false)});
test('recorrência mensal limita ao último dia',()=>assert.equal(nextDate('2027-01-31','Mensal'),'2027-02-28'));
