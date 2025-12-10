const cds = require('@sap/cds');
const { SELECT } = require('@sap/cds/lib/ql/cds-ql');

class AdminService extends cds.ApplicationService {
    init() {
        this.before(['CREATE'], this.entities.Employees, this.create_employee);
        this.before(['CREATE'], this.entities.Roles, this.create_roles);
        this.after(['UPDATE'], this.entities.Remote, this.reducer);
        return super.init();
    }
    async create_employee(req) {
        const { ID } = await SELECT.one`max(ID) as ID`.from(this.entities.Employees);
        req.data.ID = (ID || 0) + 1;
    }

    async create_roles(req) {
        const { rID } = await SELECT.one`max(rID) as rID`.from(this.entities.Roles);
        req.data.rID = (rID || 0) + 10;
    }

    async reducer(d, req) {
        req.info(req.user.id);

        const { Remote } = this.entities;
        let rID = req.params[0].ID;
        const aE = await SELECT.one.from(Remote).where({ ID: rID });
        let workDays = aE.days || 0;
        if (workDays <= 0) return;
        const employeeID = aE.employee_ID;
        const Allocation = this.entities.Allocation;
        const Employee = this.entities.Employees;
        const Roles = this.entities.Roles;

        const dest = aE.destination;
        const workHours = aE.hours * workDays;
        const q3 = SELECT.one.from(Allocation).where({ employee_ID: employeeID });
        const alloc = await cds.db.run(q3);

        const employeeRole = await SELECT.one.from(Employee).where({ ID: employeeID }).columns('role_rID');
        const roleQuota = await SELECT.one.from(Roles).where({ rID: employeeRole.role_rID }).columns('tDays', 'tHours');
        var r_Days = roleQuota.tDays - alloc.uDays;
        var r_Hours = roleQuota.tHours - alloc.uHours;
        console.log(workDays, "d.status = ", d.status)

        if (d.status == 1) {
            console.log("d.status == 1");
            if (dest == 1) {
                workDays = workHours / 8;
                if (((r_Days - workDays) < 0) || ((r_Hours - workHours) < 0)) {
                    return req.error({ code: '400', message: "Remote working Hours limit exceeding" });

                }
                console.log(workDays)
                const q2 = UPDATE(Allocation)
                    .where({ employee_ID: employeeID })
                    .with({
                        uDays: { '+=': workDays },
                        uHours: { '+=': workHours },
                    });
                await cds.db.run(q2);
            }
            else {
                if ((r_Days - workDays) < 0) {
                    return req.error({ code: '400', message: "Remote working Days limit exceeding" });
                }

                const q2 = UPDATE(Allocation)
                    .where({ employee_ID: employeeID })
                    .with({
                        uDays: { '+=': workDays },
                        uHours: { '+=': workDays * 8 },
                    });

                await cds.db.run(q2);
            }
        }
        else if (d.status == -1) {
            console.log("d.status == -1");

            if (dest == 1) {
                workDays = workHours / 8;

                const q2 = UPDATE(Allocation)
                    .where({ employee_ID: employeeID })
                    .with({
                        rDays: { '-=': workDays },
                        rHours: { '-=': workHours },
                    });
                await cds.db.run(q2);
            }
            else {

                const q2 = UPDATE(Allocation)
                    .where({ employee_ID: employeeID })
                    .with({
                        rDays: { '-=': workDays },
                        rHours: { '-=': workDays * 8 },
                    });

                await cds.db.run(q2);
            }
        }
    }
}

module.exports = AdminService;