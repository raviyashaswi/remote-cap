const cds = require('@sap/cds');
const { google } = require('googleapis');
const stream = require('stream');

class CatService extends cds.ApplicationService {
    init() {


        this.on("deleteFileAction", async (req) => {
            const { rid, id } = req.data;
            var drive = this._drive();

            try {
                await drive.files.delete({
                    fileId: id
                });
                await UPDATE(this.entities.Remote)
                    .where({ ID: rid })
                    .with({
                        remoteDoc_id: null,
                        remoteDoc_link: null,
                        remoteDoc_name: null,
                    });
                return { state: `File attachment deleted successfully.` };
            } catch (error) {
                return { state: `Error while deleting try again` };
            }

        });




        this.on("RemoteAction", async (req) => {
            var { rid, fileName, content, fromDate, toDate, employee_ID, hours, days, remarks, status, destination } = req.data;
            var bufferDays = 0;
            var bufferHours = 0;
            var remoteDoc_name = null;
            var remoteDoc_id = null;
            var remoteDoc_link = null;
            if (!fromDate || !toDate) return;
            const f = new Date(fromDate);
            const t = new Date(toDate);
            const c = new Date();
            if (f <= c) {
                return {
                    state: false,
                    Sstate: "From Date should not be before today's Date"
                };
            }
            if (t < f) {
                return {
                    state: false,
                    Sstate: "To Date must be on or after From Date"
                };
            }
            const q_holidays = SELECT.from('my.employee.remote.PublicHolidays');
            const holidaysResult = await cds.db.run(q_holidays);
            const phDates = holidaysResult.map(h => h.date);
            const phDay = holidaysResult.map(h => h.day);
            const Employee = this.entities.Employees;
            const Allocation = this.entities.Allocation;
            const Roles = this.entities.Roles;
            const Remote = this.entities.Remote;
            let from = [];
            let to = [];
            const previousAllocationquery = SELECT.from(Remote).where({ employee_ID: employee_ID });
            if (rid) {
                previousAllocationquery.and({ ID: { '!=': rid } });
                const previousRequest = await SELECT.one.from(Remote).where({ ID: rid });
                if (previousRequest) {
                    bufferDays = previousRequest.days || 0;
                    bufferHours = previousRequest.hours || 0;
                }

            }
            var previousAllocation = await cds.db.run(previousAllocationquery);
            if (previousAllocation) {
                from = previousAllocation.map(h => h.fromDate);
                to = previousAllocation.map(h => h.toDate);
            }
            let currentAllocation = await SELECT.one.from(Allocation).where({ employee_ID: employee_ID });

            const employeeRole = await SELECT.one.from(Employee).where({ ID: employee_ID }).columns('role_rID');
            const roleQuota = await SELECT.one.from(Roles).where({ rID: employeeRole.role_rID }).columns('tDays', 'tHours');
            if (!currentAllocation) {
                await INSERT.into(Allocation).entries({
                    employee_ID: employee_ID,
                    uDays: 0,
                    uHours: 0,
                    rDays: 0,
                    rHours: 0
                });

                currentAllocation = { uDays: 0, rDays: 0 };
            }
            const remainingDays = roleQuota.tDays - currentAllocation.rDays;
            var remDays = remainingDays;
            let totalDaysInRange = 0;
            let nonWorkingDays = 0;
            let iterDate = new Date(f.getTime());
            if (t.getTime() === f.getTime()) {
                let cDate = new Date(f.getTime());
                const dayOfWeek = cDate.getDay();
                const sDate = cDate.toISOString().substring(0, 10);
                if (dayOfWeek === 0 || dayOfWeek === 6) {
                    return {
                        state: false,
                        Sstate: "Day selected is a weekend"
                    };
                }
                else if (phDates.includes(sDate)) {
                    let pDay = phDates.indexOf(sDate);
                    return {
                        state: false,
                        Sstate: `The Date selected falls on Public Holiday ${phDay[pDay]}`
                    };
                }
            }

            while (iterDate <= t) {
                totalDaysInRange += 1;
                const dayOfWeek = iterDate.getDay();
                const currentDateStr = iterDate.toISOString().substring(0, 10);
                if (previousAllocation) {
                    for (let k = 0; k < from.length; k++) {
                        if ((from[k] <= currentDateStr) && (currentDateStr <= to[k])) {
                            return {
                                state: false,
                                Sstate: `Remote work request on day ${from[k]} fall under previously allocated dates .`
                            };
                        }
                    }
                }
                if (dayOfWeek === 0 || dayOfWeek === 6) {
                    nonWorkingDays += 1;
                }
                else if (phDates.includes(currentDateStr)) {
                    nonWorkingDays += 1;
                }

                iterDate.setDate(iterDate.getDate() + 1);
            }

            const requestedWorkDays = totalDaysInRange - nonWorkingDays;

            if (totalDaysInRange == nonWorkingDays) {
                return {
                    state: false,
                    Sstate: `Remote work request (${requestedWorkDays} days) fall on Public Holidays or weekend).`
                };
            }

            var rWorkDays = requestedWorkDays * hours / 8;
            if (rWorkDays > remainingDays) {
                return {
                    state: false,
                    Sstate: `Remote work request (${requestedWorkDays} days) exceeds your remaining quota (${remDays} days).`
                };
            }

            const q2 = UPDATE(Allocation)
                .where({ employee_ID: employee_ID })
                .with({
                    rDays: { '+=': (rWorkDays - bufferDays) },
                    rHours: { '+=': ((requestedWorkDays * hours) - (bufferHours * bufferDays)) },
                });
            await cds.db.run(q2);
            days = requestedWorkDays;

            if (fileName && content) {
                var h = await this.uploadToGoogleAction(fileName, content);
                remoteDoc_name = fileName;
                remoteDoc_id = h.id;
                remoteDoc_link = h.link;
            }


            if (rid === "") {
                await INSERT.into(this.entities.Remote).entries({
                    "employee_ID": employee_ID,
                    "fromDate": fromDate,
                    "toDate": toDate,
                    "days": days,
                    "hours": hours,
                    "remarks": remarks,
                    "status": status,
                    "destination": destination,
                    "remoteDoc_name": remoteDoc_name,
                    "remoteDoc_id": remoteDoc_id,
                    "remoteDoc_link": remoteDoc_link
                });
                return {
                    state: true,
                    Sstate: `Created Request of ${requestedWorkDays} remote working day/s successfully.`
                };
            }
            else {
                if (remoteDoc_id == null) {
                    var r = await SELECT.one.from(this.entities.Remote).where({ ID: rid })
                    remoteDoc_id = r.remoteDoc_id
                    remoteDoc_name = r.remoteDoc_name
                    remoteDoc_link = r.remoteDoc_link
                }
                await UPDATE(this.entities.Remote).where({ ID: rid }).with({
                    "employee_ID": employee_ID,
                    "fromDate": fromDate,
                    "toDate": toDate,
                    "days": days,
                    "hours": hours,
                    "remarks": remarks,
                    "status": status,
                    "destination": destination,
                    "remoteDoc_name": remoteDoc_name,
                    "remoteDoc_id": remoteDoc_id,
                    "remoteDoc_link": remoteDoc_link
                });
                return {
                    state: true,
                    Sstate: `Updated Request Successfully`
                };
            }

        });




        this.before(['DELETE'], this.entities.Remote, this.DeleteDate);


        return super.init();
    }
    _drive() {
        

    }

    async DeleteDate(req) {
        const d = await SELECT.one.from(this.entities.Remote).where({ ID: req.data.ID })
        await this.deleteFileAction({
            "rid" : req.data.ID ,
            "id": d.remoteDoc_id
        });
        const q2 = UPDATE(this.entities.Allocation)
            .where({ employee_ID: d.employee_ID })
            .with({
                rDays: { '-=': d.days },
                rHours: { '-=': d.days * d.hours },
            });
        await cds.db.run(q2);
        return req.notify(`Success deletion`);
    }

    async uploadToGoogleAction(fileName, content) {
        var drive = this._drive();
        const bufferStream = new stream.PassThrough();
        bufferStream.end(Buffer.from(content, 'base64'));
        try {
            const response = await drive.files.create({
                requestBody: {
                    name: fileName,
                    parents: ['1pECtksnKvLNs2VtIH1g_RoBo8JsF_uK1']
                },
                media: {
                    mimeType: 'application/octet-stream',
                    body: bufferStream
                },
                fields: 'id, webViewLink'
            });
            return { link: response.data.webViewLink, id: response.data.id };
        }
        catch (error) {
            return { link: response.data.webViewLink, id: response.data.id };
        }
    }
}


module.exports = CatService;